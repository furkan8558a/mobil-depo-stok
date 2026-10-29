-- Sentetik ornek veri (gercek isletme verisi degildir)
insert into public.warehouses(code, name) values
  ('ANA', 'Ana Depo'), ('MAM', 'Mamul Deposu');

insert into public.locations(warehouse_id, code, description)
select w.id, v.code, v.d from public.warehouses w
join (values ('ANA','A-01-01','Baglanti elemanlari rafi'),('ANA','A-01-02','Rulman rafi'),
             ('ANA','A-02-01','Sarf malzeme rafi'),('ANA','K-01-01','Sac / hammadde sahasi'),
             ('MAM','M-01-01','Mamul rafi 1'),('MAM','M-01-02','Mamul rafi 2')) v(wc, code, d)
  on w.code = v.wc;

insert into public.products(sku, name, base_unit, allow_decimal, critical_level, barcode) values
  ('CIV-M8-30', 'Civata M8x30 (zn)',        'adet', false, 500,  '8690000000011'),
  ('SMN-M8',    'Somun M8',                 'adet', false, 500,  '8690000000028'),
  ('RLM-6204',  'Rulman 6204 2RS',          'adet', false, 40,   '8690000000035'),
  ('YAG-HID46', 'Hidrolik Yag HLP46',       'lt',   true,  100,  '8690000000042'),
  ('SAC-ST37-2','Celik Sac St37 2mm',       'kg',   true,  300,  '8690000000059'),
  ('ELD-NIT-L', 'Nitril Eldiven (L)',       'adet', false, 200,  '8690000000066'),
  ('KOL-40X60', 'Karton Kutu 40x60',        'adet', false, 150,  '8690000000073');

insert into public.product_units(product_id, unit, factor)
select p.id, u.unit, u.factor from public.products p join (values
  ('CIV-M8-30','koli',100),('SMN-M8','koli',100),('RLM-6204','koli',20),
  ('YAG-HID46','varil',200),('SAC-ST37-2','palet',1000),('ELD-NIT-L','koli',50),('KOL-40X60','bag',25)
) u(sku, unit, factor) on p.sku = u.sku;

-- Acilis bakiyeleri (kullanicisiz 'acilis' hareketi olarak denetim izine yazilir)
create temp table _open(sku text, loc text, qty numeric);
insert into _open values
  ('CIV-M8-30','A-01-01',1200),('SMN-M8','A-01-01',1500),('RLM-6204','A-01-02',60),
  ('YAG-HID46','A-02-01',250),('SAC-ST37-2','K-01-01',2000),('ELD-NIT-L','A-02-01',180),('KOL-40X60','M-01-01',400);
insert into public.stock(product_id, location_id, quantity)
select p.id, l.id, o.qty from _open o join public.products p on p.sku=o.sku join public.locations l on l.code=o.loc;
insert into public.stock_transactions(tx_type, product_id, location_id, delta, entered_qty, entered_unit, balance_after, note)
select 'acilis', p.id, l.id, o.qty, o.qty, p.base_unit, o.qty, 'Acilis bakiyesi (sentetik veri)'
  from _open o join public.products p on p.sku=o.sku join public.locations l on l.code=o.loc;
drop table _open;
