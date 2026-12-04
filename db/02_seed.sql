-- SwiftStock sentetik ornek veri: katalog, tedarikciler + acilis bakiyeleri (kullanici gerektirmez)
insert into public.warehouses(code, name) values ('ANA', 'Ana Depo'), ('BOA', 'Bakım-Onarım Ara Deposu');

insert into public.locations(warehouse_id, code, description)
select w.id, v.code, v.d from public.warehouses w
join (values ('ANA','A-01-01','Baglanti elemanlari rafi'),('ANA','A-01-02','Rulman rafi'),('ANA','A-02-01','Sivi ve sarf malzeme rafi'),
             ('BOA','B-01-01','Bakim-onarim rafi 1'),('BOA','B-01-02','Bakim-onarim rafi 2')) v(wc, code, d) on w.code = v.wc;

insert into public.products(sku, name, description, base_unit, allow_decimal, critical_level, barcode) values
  ('RLM-6204',  'Rulman 6204',        'Derin oluklu bilyali rulman, 20x47x14 mm, 2RS contali',       'adet', false, 40,  '8690000000011'),
  ('RLM-6205',  'Rulman 6205',        'Derin oluklu bilyali rulman, 25x52x15 mm, 2RS contali',       'adet', false, 40,  '8690000000028'),
  ('YAG-HID46', 'Hidrolik Yağ',       'HLP 46 hidrolik sistem yagi (pres ve tezgah hidrolikleri)',   'lt',   true,  250, '8690000000035'),
  ('CIV-M10',   'Cıvata M10',         'M10x40 galvaniz altikose civata, 8.8 kalite',                 'adet', false, 500, '8690000000042'),
  ('SMN-M10',   'Somun M10',          'M10 galvaniz altikose somun, 8 kalite',                       'adet', false, 500, '8690000000059'),
  ('BAG-ELM',   'Bağlantı Elemanı',   'Karisik baglanti seti (kelepce, mafsal, pim) bakim kiti',     'adet', false, 150, '8690000000066');

insert into public.product_units(product_id, unit, factor)
select p.id, u.unit, u.factor from public.products p join (values
  ('RLM-6204','koli',20),('RLM-6205','koli',20),('YAG-HID46','varil',200),('YAG-HID46','bidon',20),
  ('CIV-M10','koli',100),('SMN-M10','koli',100),('BAG-ELM','koli',50)) u(sku, unit, factor) on p.sku = u.sku;

create temp table _open(sku text, loc text, qty numeric);
insert into _open values
  ('CIV-M10','A-01-01',1350),('SMN-M10','A-01-01',400),('BAG-ELM','A-01-01',90),
  ('RLM-6204','A-01-02',40),('RLM-6205','A-01-02',47),
  ('YAG-HID46','A-02-01',100),
  ('RLM-6204','B-01-01',20),('CIV-M10','B-01-01',100),
  ('YAG-HID46','B-01-02',120),('BAG-ELM','B-01-02',30);
insert into public.stock(product_id, location_id, quantity)
select p.id, l.id, o.qty from _open o join public.products p on p.sku=o.sku join public.locations l on l.code=o.loc;
insert into public.stock_transactions(tx_type, product_id, location_id, delta, entered_qty, entered_unit, balance_after, note)
select 'acilis', p.id, l.id, o.qty, o.qty, p.base_unit, o.qty, 'Acilis bakiyesi (sentetik veri)'
  from _open o join public.products p on p.sku=o.sku join public.locations l on l.code=o.loc;
drop table _open;

-- Ornek tedarikciler (satin alma modulu icin; sentetik)
insert into public.suppliers(name, contact_person, phone, email, address) values
  ('Anadolu Rulman A.Ş.',      'Selim Arslan',  '0212 555 01 01', 'satis@anadolurulman.example',  'İstanbul / Tuzla OSB'),
  ('Delta Endüstriyel Yağ',    'Gül Tekin',     '0232 555 02 02', 'siparis@deltayag.example',      'İzmir / Kemalpaşa'),
  ('Marmara Bağlantı Elemanları', 'Okan Yurt',  '0262 555 03 03', 'info@marmarabaglanti.example',  'Kocaeli / Gebze');
