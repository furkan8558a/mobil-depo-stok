-- Madde 4: Transferde teslim sirasinda raf secme. Supabase > SQL Editor'de BIR KEZ calistirin.
alter table public.transfers add column if not exists received_location_id uuid references public.locations(id);

drop function if exists public.rpc_transfer_receive(uuid);

create function public.rpc_transfer_receive(p_transfer_id uuid, p_location uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.transfers%rowtype; v_res jsonb; v_loc uuid; v_wh_plan uuid; v_wh_new uuid;
begin
  perform public._require_role('personel');
  t := public._tr_lock(p_transfer_id, 'sevkiyatta', 'teslim_alindi');
  if not public.can_use_warehouse((select warehouse_id from public.locations where id = t.to_location_id)) then
    raise exception 'E_FORBIDDEN_WAREHOUSE: Bu transferi teslim alma yetkiniz yok (hedef depo yetkisi gerekir).';
  end if;
  if t.status = 'teslim_alindi' then return jsonb_build_object('ok', true, 'duplicate', true, 'transfer_id', t.id); end if;
  v_loc := coalesce(p_location, t.to_location_id);
  v_wh_plan := (select warehouse_id from public.locations where id = t.to_location_id);
  v_wh_new := public._loc_wh(v_loc);          -- raf yoksa veya pasifse hata verir
  if v_wh_new <> v_wh_plan then
    raise exception 'E_BAD_LOCATION: Teslim rafi, transferin hedef deposunda olmalidir.';
  end if;
  update public.transfers set status = 'teslim_alindi', received_by = auth.uid(), received_at = now(), received_location_id = v_loc where id = t.id;
  v_res := public._move('transfer_giris', t.product_id, v_loc, t.quantity, null, null,
                        public._tr_label(t.transfer_no) || ' teslim alindi', null, t.id);
  perform public._tr_event(t.id, 'teslim_alindi');
  return v_res || jsonb_build_object('transfer_id', t.id);
end $$;

create or replace view public.v_transfers_all with (security_invoker = true) as
select t.id, t.transfer_no, t.status, t.quantity, t.created_at, t.received_at, t.cancel_reason, t.reason, t.requested_date, t.note,
       p.sku, p.name as product_name, p.base_unit,
       wf.id as from_warehouse_id, wt.id as to_warehouse_id,
       wf.name as from_warehouse_name, lf.code as from_code, wt.name as to_warehouse_name, lt.code as to_code,
       public.display_name(t.created_by) as started_by, public.display_name(t.received_by) as received_by_name,
       (t.status not in ('teslim_alindi','iptal') and now() - t.created_at > interval '24 hours') as is_overdue,
       lr.code as received_code
  from public.transfers t
  join public.products p on p.id = t.product_id
  join public.locations lf on lf.id = t.from_location_id join public.warehouses wf on wf.id = lf.warehouse_id
  join public.locations lt on lt.id = t.to_location_id   join public.warehouses wt on wt.id = lt.warehouse_id
  left join public.locations lr on lr.id = t.received_location_id;

grant execute on function public.rpc_transfer_receive(uuid, uuid) to authenticated;
