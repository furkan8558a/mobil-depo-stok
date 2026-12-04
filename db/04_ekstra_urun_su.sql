-- SwiftStock: barkod okutma denemesi icin ek urun (su sisesi).
-- Supabase > SQL Editor'de calistirin. Tekrar calistirirsaniz ikinci kez eklemez.
insert into public.products(sku, name, description, base_unit, allow_decimal, critical_level, barcode)
select 'SU-05LT', 'Su Şişesi 0,5 lt', 'Barkod okutma denemesi icin ek urun (EAN-13 8698980922379)', 'adet', false, 20, '8698980922379'
where not exists (select 1 from public.products where sku = 'SU-05LT' or barcode = '8698980922379');

-- Kontrol: 1 satir donmelidir
select sku, name, barcode, base_unit, is_active from public.products where barcode = '8698980922379';
