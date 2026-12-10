-- Madde 6: Stok cikisinda neden zorunlulugu. Supabase > SQL Editor'de BIR KEZ calistirin.
-- Dikkat: Bu SQL ile yeni web surumu BIRLIKTE yayinlanmalidir (eski ekran nedensiz cikis gonderirse reddedilir).
alter table public.stock_transactions add column if not exists reason_code text
  check (reason_code is null or reason_code in ('is_emri_ariza','tuketim','fire_hurda','numune','diger'));

drop function if exists public._move(text, uuid, uuid, numeric, numeric, text, text, text, uuid, text, uuid);
drop function if exists public.rpc_stock_out(uuid, uuid, numeric, text, text, text);

create function public._move(p_type text, p_product uuid, p_loc uuid, p_delta numeric,
                             p_entered_qty numeric, p_entered_unit text, p_note text,
                             p_key text, p_transfer uuid, p_hash text default null, p_purchase uuid default null, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_q numeric; v_new numeric; v_tx uuid;
begin
  insert into public.stock(product_id, location_id, quantity) values (p_product, p_loc, 0)
    on conflict (product_id, location_id) do nothing;
  select quantity into v_q from public.stock where product_id = p_product and location_id = p_loc for update;
  v_new := v_q + p_delta;
  if v_new < 0 then
    raise exception 'E_INSUFFICIENT_STOCK: Mevcut: %, istenen: %.', trim_scale(v_q), trim_scale(-p_delta);
  end if;
  update public.stock set quantity = v_new, updated_at = now() where product_id = p_product and location_id = p_loc;
  insert into public.stock_transactions(tx_type, product_id, location_id, delta, entered_qty, entered_unit,
                                        balance_after, transfer_id, purchase_id, note, reason_code, user_id, idempotency_key, request_hash)
    values (p_type, p_product, p_loc, p_delta, p_entered_qty, p_entered_unit, v_new, p_transfer, p_purchase,
            nullif(trim(p_note), ''), p_reason, auth.uid(), p_key, p_hash)
    returning id into v_tx;
  return jsonb_build_object('ok', true, 'duplicate', false, 'transaction_id', v_tx, 'balance_after', v_new,
                            'transfer_id', p_transfer);
end $$;

create function public.rpc_stock_out(p_product uuid, p_location uuid, p_qty numeric, p_unit text,
                                     p_key text, p_note text default null, p_reason text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_dup jsonb; v_base numeric; v_h text;
begin
  perform public._require_role('personel');
  perform public._require_warehouse_access(p_location);
  -- Cikis nedeni zorunlu; 'diger' secilirse aciklama da zorunlu
  if p_reason is null or p_reason not in ('is_emri_ariza','tuketim','fire_hurda','numune','diger') then
    raise exception 'E_REASON_REQUIRED: Cikis nedeni secmek zorunludur.';
  end if;
  if p_reason = 'diger' and (p_note is null or length(trim(p_note)) < 3) then
    raise exception 'E_REASON_REQUIRED: "Diger" nedeni icin aciklama yazmak zorunludur.';
  end if;
  v_h := md5(concat_ws('|', 'out', p_product, p_location, p_qty, p_unit, p_reason));
  v_dup := public._idem_begin(p_key, v_h);  if v_dup is not null then return v_dup; end if;
  v_base := public._to_base(p_product, p_qty, p_unit);
  return public._move('cikis', p_product, p_location, -v_base, p_qty, p_unit, p_note, p_key, null, v_h, null, p_reason);
end $$;

create or replace view public.v_history with (security_invoker = true) as
select x.id, x.created_at, x.tx_type, x.delta, x.entered_qty, x.entered_unit, x.balance_after, x.note,
       p.sku, p.name as product_name, p.base_unit, l.code as location_code, w.code as warehouse_code, w.name as warehouse_name,
       x.user_id, pr.full_name as user_name,
       case when tr.id is not null then 'TR-' || lpad(tr.transfer_no::text, 4, '0')
            when pq.id is not null then 'SA-' || lpad(pq.request_no::text, 4, '0') end as ref_no,
       x.reason_code
  from public.stock_transactions x
  join public.products p on p.id = x.product_id
  join public.locations l on l.id = x.location_id
  join public.warehouses w on w.id = l.warehouse_id
  left join public.profiles pr on pr.id = x.user_id
  left join public.transfers tr on tr.id = x.transfer_id
  left join public.purchase_requests pq on pq.id = x.purchase_id;

revoke all on function public._move(text, uuid, uuid, numeric, numeric, text, text, text, uuid, text, uuid, text) from public, anon, authenticated;
revoke all on function public.rpc_stock_out(uuid, uuid, numeric, text, text, text, text) from public, anon;
grant execute on function public.rpc_stock_out(uuid, uuid, numeric, text, text, text, text) to authenticated;
