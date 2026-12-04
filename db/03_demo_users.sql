-- =====================================================================
-- SwiftStock demo kullanicilari + demo etkinlik verisi
--
-- ONCE Supabase panelinden (Authentication > Users > Add user; "Auto Confirm User" isaretli) su 4 hesabi olusturun:
--   ahmet.yilmaz@swiftstock.test   -> Depo Personeli (Ana Depo)
--   elif.demir@swiftstock.test     -> Depo Personeli (Mamul Deposu)
--   mehmet.kaya@swiftstock.test    -> Depo Sorumlusu
--   ayse.celik@swiftstock.test     -> Yonetici
-- Sifreleri SIZ belirlersiniz. Bu dosyada ve depoda hicbir sifre YOKTUR.
--
-- Sonra bu dosyayi SQL Editor'de calistirin. Betik:
--   1) hesaplari etkinlestirir, rol ve depo yetkisi verir (tekrar calistirilabilir),
--   2) demo hareketlerini GERCEK rpc_* fonksiyonlariyla uretir (kurallar ayni sekilde isler),
--   3) gecmis tarihli gorunmesi icin hareket tarihlerini geriye ceker (yalniz bu seed'de; tetikleyici gecici kapatilir).
-- Demo hareketler zaten uretildiyse ikinci kez uretmez.
-- =====================================================================
do $$
declare
  u_ahmet uuid; u_elif uuid; u_mehmet uuid; u_ayse uuid;
  w_ana uuid; w_mam uuid;
  p_r4 uuid; p_r5 uuid; p_yag uuid; p_civ uuid; p_smn uuid; p_bag uuid;
  l_a1 uuid; l_a2 uuid; l_a3 uuid; l_b1 uuid; l_b2 uuid;
  r jsonb; t uuid;
begin
  select id into u_ahmet  from auth.users where email = 'ahmet.yilmaz@swiftstock.test';
  select id into u_elif   from auth.users where email = 'elif.demir@swiftstock.test';
  select id into u_mehmet from auth.users where email = 'mehmet.kaya@swiftstock.test';
  select id into u_ayse   from auth.users where email = 'ayse.celik@swiftstock.test';
  if u_ahmet is null or u_elif is null or u_mehmet is null or u_ayse is null then
    raise exception 'Once Authentication > Users bolumunden 4 demo hesabi olusturun (dosya basindaki aciklamaya bakin).';
  end if;
  select id into w_ana from public.warehouses where code = 'ANA';
  select id into w_mam from public.warehouses where code = 'MAM';

  update public.profiles set full_name = 'Ahmet Yılmaz', role = 'personel', is_active = true where id = u_ahmet;
  update public.profiles set full_name = 'Elif Demir',   role = 'personel', is_active = true where id = u_elif;
  update public.profiles set full_name = 'Mehmet Kaya',  role = 'sorumlu',  is_active = true where id = u_mehmet;
  update public.profiles set full_name = 'Ayşe Çelik',   role = 'yonetici', is_active = true where id = u_ayse;
  delete from public.user_warehouses where user_id in (u_ahmet, u_elif, u_mehmet, u_ayse);
  insert into public.user_warehouses(user_id, warehouse_id) values (u_ahmet, w_ana), (u_elif, w_mam);

  if exists (select 1 from public.stock_transactions where tx_type <> 'acilis') then
    raise notice 'Demo hareketleri zaten uretilmis; yalnizca profiller guncellendi.'; return;
  end if;

  select id into p_r4  from public.products where sku = 'RLM-6204';   select id into p_r5  from public.products where sku = 'RLM-6205';
  select id into p_yag from public.products where sku = 'YAG-HID46';  select id into p_civ from public.products where sku = 'CIV-M10';
  select id into p_smn from public.products where sku = 'SMN-M10';    select id into p_bag from public.products where sku = 'BAG-ELM';
  select id into l_a1 from public.locations where code = 'A-01-01';   select id into l_a2 from public.locations where code = 'A-01-02';
  select id into l_a3 from public.locations where code = 'A-02-01';   select id into l_b1 from public.locations where code = 'B-01-01';
  select id into l_b2 from public.locations where code = 'B-01-02';

  alter table public.stock_transactions disable trigger tx_no_update_delete;

  -- 72 sa once: Ahmet Rulman 6204 girisi (A-01-02: 40 -> 60)
  perform set_config('request.jwt.claims', json_build_object('sub', u_ahmet)::text, true);
  r := public.rpc_stock_in(p_r4, l_a2, 20, 'adet', 'seed-ahmet-in-rlm6204', 'Tedarikçi irsaliyesi ile giriş');
  update public.stock_transactions set created_at = now() - interval '72 hours' where id = (r->>'transaction_id')::uuid;

  -- 48 sa once: Ahmet Civata M10 cikisi
  r := public.rpc_stock_out(p_civ, l_a1, 50, 'adet', 'seed-ahmet-out-civ10', 'Hat-2 bakım çalışması');
  update public.stock_transactions set created_at = now() - interval '48 hours' where id = (r->>'transaction_id')::uuid;

  -- 47 sa once: Ahmet Ana -> Mamul Civata transferi; 36 sa once Elif teslim alir
  r := public.rpc_transfer_start(p_civ, l_a1, l_b1, 200, 'adet', 'seed-ahmet-tr1', 'Mamul hattı ihtiyacı'); t := (r->>'transfer_id')::uuid;
  update public.transfers set created_at = now() - interval '47 hours' where id = t;
  update public.stock_transactions set created_at = now() - interval '47 hours' where transfer_id = t;
  perform set_config('request.jwt.claims', json_build_object('sub', u_elif)::text, true);
  perform public.rpc_transfer_receive(t);
  update public.transfers set received_at = now() - interval '36 hours' where id = t;
  update public.stock_transactions set created_at = now() - interval '36 hours' where transfer_id = t and tx_type = 'transfer_giris';

  -- 30 sa once: Ahmet Hidrolik Yag transferi -> HALA YOLDA = 24 saati asmis (geciken)
  perform set_config('request.jwt.claims', json_build_object('sub', u_ahmet)::text, true);
  r := public.rpc_transfer_start(p_yag, l_a3, l_b2, 20, 'lt', 'seed-ahmet-tr3', 'Acil hidrolik yağ ihtiyacı'); t := (r->>'transfer_id')::uuid;
  update public.transfers set created_at = now() - interval '30 hours' where id = t;
  update public.stock_transactions set created_at = now() - interval '30 hours' where transfer_id = t;

  -- 28 sa once: Elif Baglanti Elemani girisi
  perform set_config('request.jwt.claims', json_build_object('sub', u_elif)::text, true);
  r := public.rpc_stock_in(p_bag, l_b2, 10, 'adet', 'seed-elif-in-bag', 'Bakım kiti tamamlama');
  update public.stock_transactions set created_at = now() - interval '28 hours' where id = (r->>'transaction_id')::uuid;

  -- 26 sa once: Elif Mamul -> Ana Yag transferi; 2 sa once Ahmet teslim alir
  r := public.rpc_transfer_start(p_yag, l_b2, l_a3, 10, 'lt', 'seed-elif-tr4', 'Bakım için yağ'); t := (r->>'transfer_id')::uuid;
  update public.transfers set created_at = now() - interval '26 hours' where id = t;
  update public.stock_transactions set created_at = now() - interval '26 hours' where transfer_id = t;
  perform set_config('request.jwt.claims', json_build_object('sub', u_ahmet)::text, true);
  perform public.rpc_transfer_receive(t);
  update public.transfers set received_at = now() - interval '2 hours' where id = t;
  update public.stock_transactions set created_at = now() - interval '2 hours' where transfer_id = t and tx_type = 'transfer_giris';

  -- 20 sa once: Elif transfer baslatir; 19 sa once sorumlu GEREKCELI iptal eder
  perform set_config('request.jwt.claims', json_build_object('sub', u_elif)::text, true);
  r := public.rpc_transfer_start(p_civ, l_b1, l_a1, 50, 'adet', 'seed-elif-tr5', 'Ana depoya iade'); t := (r->>'transfer_id')::uuid;
  update public.transfers set created_at = now() - interval '20 hours' where id = t;
  update public.stock_transactions set created_at = now() - interval '20 hours' where transfer_id = t;
  perform set_config('request.jwt.claims', json_build_object('sub', u_mehmet)::text, true);
  perform public.rpc_transfer_cancel(t, 'Yanlış raf seçimi, transfer iptal edildi');
  update public.transfers set received_at = now() - interval '19 hours' where id = t;
  update public.stock_transactions set created_at = now() - interval '19 hours' where transfer_id = t and tx_type = 'transfer_iade';

  -- 18 sa once: Sorumlu sayimi: Rulman 6205 sistem 47, sayilan 45 (fark -2)
  r := public.rpc_count_adjust(p_r5, l_a2, 45, 'Fiziksel sayım farkı: 2 adet eksik bulundu', 'seed-mehmet-count-r5');
  update public.stock_transactions set created_at = now() - interval '18 hours' where id = (r->>'transaction_id')::uuid;
  update public.stock_counts set created_at = now() - interval '18 hours' where transaction_id = (r->>'transaction_id')::uuid;

  -- Bugun: Ahmet Somun cikisi ve Baglanti Elemani transferi (yolda)
  perform set_config('request.jwt.claims', json_build_object('sub', u_ahmet)::text, true);
  perform public.rpc_stock_out(p_smn, l_a1, 20, 'adet', 'seed-ahmet-out-smn', 'Pres bakım');
  perform public.rpc_transfer_start(p_bag, l_a1, l_b1, 10, 'adet', 'seed-ahmet-tr2', 'Mamul rafı takviyesi');

  alter table public.stock_transactions enable trigger tx_no_update_delete;
  perform set_config('request.jwt.claims', '', true);
  raise notice 'Demo kullanicilari ve demo hareketleri hazir.';
end $$;
