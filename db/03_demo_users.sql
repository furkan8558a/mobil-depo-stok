-- =====================================================================
-- SwiftStock demo kullanicilari + demo etkinlik verisi
--
-- ONCE Supabase panelinden (Authentication > Users > Add user; "Auto Confirm User" isaretli) su 5 hesabi olusturun:
--   ahmet.yilmaz@swiftstock.test   -> Depo Personeli (Ana Depo)
--   elif.demir@swiftstock.test     -> Depo Personeli (Bakim-Onarim Ara Deposu)
--   mehmet.kaya@swiftstock.test    -> Depo Sorumlusu
--   can.aksoy@swiftstock.test      -> Satin Alma Personeli
--   ayse.celik@swiftstock.test     -> Yonetici
-- Sifreleri SIZ belirlersiniz. Bu dosyada ve depoda hicbir sifre YOKTUR.
--
-- Sonra bu dosyayi SQL Editor'de calistirin. Betik:
--   1) hesaplari etkinlestirir, rol ve depo yetkisi verir (tekrar calistirilabilir),
--   2) demo hareketlerini GERCEK rpc_* fonksiyonlariyla uretir (transfer ve satin alma kurallari ayni sekilde isler),
--   3) gecmis tarihli gorunmesi icin tarihleri geriye ceker (yalniz bu seed'de; degistirilemezlik tetikleyicileri gecici kapatilir).
-- Demo hareketler zaten uretildiyse ikinci kez uretmez.
-- =====================================================================
create or replace function pg_temp.shift_tr(p_id uuid, p_hours numeric) returns void language plpgsql as $f$
declare n int := 0; r record;
begin
  -- talep p_hours saat once olusur; sonraki her asama 1 saat arayla ilerler
  update public.transfers set created_at = now() - (p_hours || ' hours')::interval where id = p_id;
  for r in select id from public.transfer_events where transfer_id = p_id order by seq loop
    update public.transfer_events set at = now() - ((p_hours - n) || ' hours')::interval where id = r.id; n := n + 1;
  end loop;
  n := 0;
  for r in select id from public.stock_transactions where transfer_id = p_id order by created_at, id loop
    update public.stock_transactions set created_at = (select at from public.transfer_events e where e.transfer_id = p_id
      and e.status = case tx_type when 'transfer_cikis' then 'sevkiyatta' when 'transfer_giris' then 'teslim_alindi' else 'iptal' end limit 1) where id = r.id;
  end loop;
  update public.transfers set received_at = (select at from public.transfer_events e where e.transfer_id = p_id and e.status in ('teslim_alindi','iptal') limit 1)
   where id = p_id and status in ('teslim_alindi','iptal');
end $f$;
create or replace function pg_temp.shift_pr(p_id uuid, p_hours numeric) returns void language plpgsql as $f$
declare n int := 0; r record;
begin
  update public.purchase_requests set created_at = now() - (p_hours || ' hours')::interval where id = p_id;
  for r in select id from public.purchase_events where request_id = p_id order by seq loop
    update public.purchase_events set at = now() - ((p_hours - n * 3) || ' hours')::interval where id = r.id; n := n + 1;
  end loop;
  update public.goods_receipts set received_at = (select at from public.purchase_events e where e.request_id = p_id and e.status = 'mal_kabul' limit 1),
         approved_at = case when approved_at is not null then (select at from public.purchase_events e where e.request_id = p_id and e.status = 'tamamlandi' limit 1) end
   where request_id = p_id;
  update public.stock_transactions set created_at = (select at from public.purchase_events e where e.request_id = p_id and e.status = 'mal_kabul' limit 1) where purchase_id = p_id;
end $f$;

do $$
declare
  u_ahmet uuid; u_elif uuid; u_mehmet uuid; u_can uuid; u_ayse uuid;
  w_ana uuid; w_boa uuid;
  p_r4 uuid; p_r5 uuid; p_yag uuid; p_civ uuid; p_smn uuid; p_bag uuid;
  l_a1 uuid; l_a2 uuid; l_a3 uuid; l_b1 uuid; l_b2 uuid;
  s_rul uuid; s_yag uuid; s_bag uuid;
  r jsonb; t uuid; pr uuid; qid uuid;
begin
  select id into u_ahmet  from auth.users where email = 'ahmet.yilmaz@swiftstock.test';
  select id into u_elif   from auth.users where email = 'elif.demir@swiftstock.test';
  select id into u_mehmet from auth.users where email = 'mehmet.kaya@swiftstock.test';
  select id into u_can    from auth.users where email = 'can.aksoy@swiftstock.test';
  select id into u_ayse   from auth.users where email = 'ayse.celik@swiftstock.test';
  if u_ahmet is null or u_elif is null or u_mehmet is null or u_can is null or u_ayse is null then
    raise exception 'Once Authentication > Users bolumunden 5 demo hesabi olusturun (dosya basindaki aciklamaya bakin).';
  end if;
  select id into w_ana from public.warehouses where code = 'ANA';
  select id into w_boa from public.warehouses where code = 'BOA';

  update public.profiles set full_name = 'Ahmet Yılmaz', role = 'personel',   is_active = true, department = 'Ana Depo'                 where id = u_ahmet;
  update public.profiles set full_name = 'Elif Demir',   role = 'personel',   is_active = true, department = 'Bakım-Onarım'             where id = u_elif;
  update public.profiles set full_name = 'Mehmet Kaya',  role = 'sorumlu',    is_active = true, department = 'Depo Yönetimi'            where id = u_mehmet;
  update public.profiles set full_name = 'Can Aksoy',    role = 'satin_alma', is_active = true, department = 'Satın Alma'               where id = u_can;
  update public.profiles set full_name = 'Ayşe Çelik',   role = 'yonetici',   is_active = true, department = 'Bilgi Sistemleri'        where id = u_ayse;
  delete from public.user_warehouses where user_id in (u_ahmet, u_elif, u_mehmet, u_can, u_ayse);
  insert into public.user_warehouses(user_id, warehouse_id) values (u_ahmet, w_ana), (u_elif, w_boa);

  if exists (select 1 from public.stock_transactions where tx_type <> 'acilis') then
    raise notice 'Demo hareketleri zaten uretilmis; yalnizca profiller guncellendi.'; return;
  end if;

  select id into p_r4  from public.products where sku = 'RLM-6204';   select id into p_r5  from public.products where sku = 'RLM-6205';
  select id into p_yag from public.products where sku = 'YAG-HID46';  select id into p_civ from public.products where sku = 'CIV-M10';
  select id into p_smn from public.products where sku = 'SMN-M10';    select id into p_bag from public.products where sku = 'BAG-ELM';
  select id into l_a1 from public.locations where code = 'A-01-01';   select id into l_a2 from public.locations where code = 'A-01-02';
  select id into l_a3 from public.locations where code = 'A-02-01';   select id into l_b1 from public.locations where code = 'B-01-01';
  select id into l_b2 from public.locations where code = 'B-01-02';
  select id into s_rul from public.suppliers where name like 'Anadolu Rulman%';
  select id into s_yag from public.suppliers where name like 'Delta End%';
  select id into s_bag from public.suppliers where name like 'Marmara Ba%';

  alter table public.stock_transactions disable trigger tx_no_update_delete;
  alter table public.transfer_events    disable trigger trev_immutable;
  alter table public.purchase_events    disable trigger pev_immutable;

  -- ===== Stok girisi/cikisi/sayim (tarihler geriye cekilir) =====
  perform set_config('request.jwt.claims', json_build_object('sub', u_ahmet)::text, true);
  r := public.rpc_stock_in(p_r4, l_a2, 20, 'adet', 'seed-ahmet-in-rlm6204', 'Tedarikçi irsaliyesi ile giriş');   -- A-01-02: 40 -> 60
  update public.stock_transactions set created_at = now() - interval '72 hours' where id = (r->>'transaction_id')::uuid;
  r := public.rpc_stock_out(p_civ, l_a1, 50, 'adet', 'seed-ahmet-out-civ10', 'Hat-2 bakım çalışması', 'is_emri_ariza');
  update public.stock_transactions set created_at = now() - interval '48 hours' where id = (r->>'transaction_id')::uuid;
  perform set_config('request.jwt.claims', json_build_object('sub', u_elif)::text, true);
  r := public.rpc_stock_in(p_bag, l_b2, 10, 'adet', 'seed-elif-in-bag', 'Bakım kiti tamamlama');
  update public.stock_transactions set created_at = now() - interval '28 hours' where id = (r->>'transaction_id')::uuid;

  -- ===== Depolar arasi transferler (5 asama) =====
  -- TR-0001: TAMAMLANDI. Elif talep eder; Mehmet onaylar; Ahmet hazirlar+sevk eder; Elif teslim alir.
  perform set_config('request.jwt.claims', json_build_object('sub', u_elif)::text, true);
  r := public.rpc_transfer_request(p_civ, l_a1, l_b1, 200, 'adet', 'bakim_ihtiyaci', 'Bakım hattı bağlantı elemanı ihtiyacı', null, 'seed-tr-0001'); t := (r->>'transfer_id')::uuid;
  perform set_config('request.jwt.claims', json_build_object('sub', u_mehmet)::text, true);  perform public.rpc_transfer_approve(t);
  perform set_config('request.jwt.claims', json_build_object('sub', u_ahmet)::text, true);   perform public.rpc_transfer_prepare(t); perform public.rpc_transfer_ship(t);
  perform set_config('request.jwt.claims', json_build_object('sub', u_elif)::text, true);    perform public.rpc_transfer_receive(t);
  perform pg_temp.shift_tr(t, 47);

  -- TR-0002: SEVKIYATTA ve 24 saati asmis (geciken). Hidrolik yag, Bakim-Onarim'a.
  perform set_config('request.jwt.claims', json_build_object('sub', u_elif)::text, true);
  r := public.rpc_transfer_request(p_yag, l_a3, l_b2, 20, 'lt', 'acil_ariza', 'Acil hidrolik yağ ihtiyacı', null, 'seed-tr-0002'); t := (r->>'transfer_id')::uuid;
  perform set_config('request.jwt.claims', json_build_object('sub', u_mehmet)::text, true);  perform public.rpc_transfer_approve(t);
  perform set_config('request.jwt.claims', json_build_object('sub', u_ahmet)::text, true);   perform public.rpc_transfer_prepare(t); perform public.rpc_transfer_ship(t);
  perform pg_temp.shift_tr(t, 30);

  -- TR-0003: ONAYLANDI. Bakim ekibi 5 adet Rulman 6204 istiyor (hazirlik bekliyor).
  perform set_config('request.jwt.claims', json_build_object('sub', u_elif)::text, true);
  r := public.rpc_transfer_request(p_r4, l_a2, l_b1, 5, 'adet', 'bakim_ihtiyaci', 'Bakım ekibi 5 adet rulman talep ediyor', null, 'seed-tr-0003'); t := (r->>'transfer_id')::uuid;
  perform set_config('request.jwt.claims', json_build_object('sub', u_mehmet)::text, true);  perform public.rpc_transfer_approve(t);
  perform pg_temp.shift_tr(t, 3);

  -- TR-0004: TALEP (onay bekliyor)
  perform set_config('request.jwt.claims', json_build_object('sub', u_elif)::text, true);
  r := public.rpc_transfer_request(p_bag, l_a1, l_b1, 10, 'adet', 'stok_dengeleme', 'Bakım rafı takviyesi', null, 'seed-tr-0004'); t := (r->>'transfer_id')::uuid;
  perform pg_temp.shift_tr(t, 1);

  -- TR-0005: IPTAL (hazirlik asamasinda sorumlu gerekceyle iptal etti; stok hic degismedi)
  perform set_config('request.jwt.claims', json_build_object('sub', u_elif)::text, true);
  r := public.rpc_transfer_request(p_civ, l_a1, l_b1, 50, 'adet', 'iade', 'Ana depoya iade', null, 'seed-tr-0005'); t := (r->>'transfer_id')::uuid;
  perform set_config('request.jwt.claims', json_build_object('sub', u_mehmet)::text, true);  perform public.rpc_transfer_approve(t);
  perform set_config('request.jwt.claims', json_build_object('sub', u_ahmet)::text, true);   perform public.rpc_transfer_prepare(t);
  perform set_config('request.jwt.claims', json_build_object('sub', u_mehmet)::text, true);  perform public.rpc_transfer_cancel(t, 'Yanlış raf seçimi, transfer iptal edildi');
  perform pg_temp.shift_tr(t, 20);

  -- ===== Sayim =====
  perform set_config('request.jwt.claims', json_build_object('sub', u_mehmet)::text, true);
  r := public.rpc_count_adjust(p_r5, l_a2, 45, 'Fiziksel sayım farkı: 2 adet eksik bulundu', 'seed-mehmet-count-r5');
  update public.stock_transactions set created_at = now() - interval '18 hours' where id = (r->>'transaction_id')::uuid;
  update public.stock_counts set created_at = now() - interval '18 hours' where transaction_id = (r->>'transaction_id')::uuid;

  -- ===== Satin alma =====
  -- SA-0001: TAMAMLANDI (10 gun once). Ahmet bildirir, Mehmet onaylar, Can tedarikci secip siparis verir, Ahmet mal kabul eder, Mehmet onaylar.
  perform set_config('request.jwt.claims', json_build_object('sub', u_ahmet)::text, true);
  r := public.rpc_pr_create(p_r5, 100, 'adet', 'Rulman 6205 stoğu kritik seviyeye yaklaştı', 'yuksek', current_date, null, 'Bakım planı için gerekli', null, 'seed-sa-0001'); pr := (r->>'request_id')::uuid;
  perform set_config('request.jwt.claims', json_build_object('sub', u_mehmet)::text, true);  perform public.rpc_pr_approve(pr);
  perform set_config('request.jwt.claims', json_build_object('sub', u_can)::text, true);
  perform public.rpc_quote_add(pr, s_rul, 14.50, 5, 'Stokta mevcut');
  r := public.rpc_quote_add(pr, s_yag, 16.00, 3, 'Hızlı teslim'); 
  perform public.rpc_quote_select((select id from public.supplier_quotes where request_id = pr and supplier_id = s_rul));
  perform public.rpc_order_create(pr, 100, 14.50, current_date + 5, current_date, 'Anadolu Rulman ile fiyat netleşti');
  perform public.rpc_order_advance(pr, 'siparis_verildi'); perform public.rpc_order_advance(pr, 'teslimat_bekleniyor');
  perform set_config('request.jwt.claims', json_build_object('sub', u_ahmet)::text, true);
  perform public.rpc_goods_receive(pr, l_a2, 98, 3, current_date, '3 adet ambalaj hasarlı, 95 adet kabul edildi');
  perform set_config('request.jwt.claims', json_build_object('sub', u_mehmet)::text, true);  perform public.rpc_receipt_approve(pr);
  perform pg_temp.shift_pr(pr, 240);
  update public.purchase_orders set order_date = current_date - 9, expected_date = current_date - 5 where request_id = pr;

  -- SA-0002: TESLIMAT BEKLENIYOR (zamaninda)
  perform set_config('request.jwt.claims', json_build_object('sub', u_elif)::text, true);
  r := public.rpc_pr_create(p_yag, 200, 'lt', 'Hidrolik yağ tüketimi arttı', 'normal', current_date + 7, null, null, null, 'seed-sa-0002'); pr := (r->>'request_id')::uuid;
  perform set_config('request.jwt.claims', json_build_object('sub', u_mehmet)::text, true);  perform public.rpc_pr_approve(pr);
  perform set_config('request.jwt.claims', json_build_object('sub', u_can)::text, true);
  perform public.rpc_quote_add(pr, s_yag, 38.00, 4, null);
  perform public.rpc_quote_select((select id from public.supplier_quotes where request_id = pr));
  perform public.rpc_order_create(pr, 200, 38.00, current_date + 4, current_date, null);
  perform public.rpc_order_advance(pr, 'siparis_verildi'); perform public.rpc_order_advance(pr, 'teslimat_bekleniyor');
  perform pg_temp.shift_pr(pr, 50);

  -- SA-0003: GECIKEN SIPARIS (beklenen teslim tarihi gecti)
  perform set_config('request.jwt.claims', json_build_object('sub', u_ahmet)::text, true);
  r := public.rpc_pr_create(p_bag, 300, 'adet', 'Bakım kiti stoğu tükeniyor', 'acil', current_date, null, null, null, 'seed-sa-0003'); pr := (r->>'request_id')::uuid;
  perform set_config('request.jwt.claims', json_build_object('sub', u_mehmet)::text, true);  perform public.rpc_pr_approve(pr);
  perform set_config('request.jwt.claims', json_build_object('sub', u_can)::text, true);
  perform public.rpc_quote_add(pr, s_bag, 22.00, 7, null);
  perform public.rpc_quote_select((select id from public.supplier_quotes where request_id = pr));
  perform public.rpc_order_create(pr, 300, 22.00, current_date + 7, current_date, 'Acil sipariş');
  perform public.rpc_order_advance(pr, 'siparis_verildi');
  perform pg_temp.shift_pr(pr, 170);
  update public.purchase_orders set order_date = current_date - 7, expected_date = current_date - 2 where request_id = pr;

  -- SA-0004: ONAYLANDI (teklif bekliyor)
  perform set_config('request.jwt.claims', json_build_object('sub', u_ahmet)::text, true);
  r := public.rpc_pr_create(p_civ, 1000, 'adet', 'Cıvata M10 stoğu kritik seviyenin altında', 'yuksek', current_date + 10, null, null, null, 'seed-sa-0004'); pr := (r->>'request_id')::uuid;
  perform set_config('request.jwt.claims', json_build_object('sub', u_mehmet)::text, true);  perform public.rpc_pr_approve(pr);
  perform pg_temp.shift_pr(pr, 8);

  -- SA-0005: TALEP (sorumlu onayi bekliyor)
  perform set_config('request.jwt.claims', json_build_object('sub', u_ahmet)::text, true);
  r := public.rpc_pr_create(p_smn, 600, 'adet', 'Somun M10 stoğu azaldı', 'normal', current_date + 14, null, null, null, 'seed-sa-0005'); pr := (r->>'request_id')::uuid;
  perform pg_temp.shift_pr(pr, 2);

  -- Bugun: Ahmet somun cikisi
  perform set_config('request.jwt.claims', json_build_object('sub', u_ahmet)::text, true);
  perform public.rpc_stock_out(p_smn, l_a1, 20, 'adet', 'seed-ahmet-out-smn', 'Pres bakım', 'is_emri_ariza');

  alter table public.stock_transactions enable trigger tx_no_update_delete;
  alter table public.transfer_events    enable trigger trev_immutable;
  alter table public.purchase_events    enable trigger pev_immutable;
  perform set_config('request.jwt.claims', '', true);
  raise notice 'Demo kullanicilari ve demo hareketleri hazir.';
end $$;
