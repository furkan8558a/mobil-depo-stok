-- Demo kullanicilari Supabase Dashboard > Authentication > Users bolumunden OLUSTURULUR (sifre orada belirlenir).
-- Olusturduktan sonra asagidaki e-posta adreslerini kendi hesaplarinizla degistirip bu dosyayi SQL Editor'de calistirin.
update public.profiles set role = 'sorumlu', is_active = true, full_name = 'Depo Sorumlusu (Demo)'
 where id = (select id from auth.users where email = 'sorumlu@demo.test');

update public.profiles set is_active = true, full_name = 'Depo Personeli (Demo)'
 where id = (select id from auth.users where email = 'personel@demo.test');

insert into public.user_warehouses(user_id, warehouse_id)
select u.id, w.id from auth.users u cross join public.warehouses w
 where u.email = 'personel@demo.test' and w.code = 'ANA'
on conflict do nothing;
