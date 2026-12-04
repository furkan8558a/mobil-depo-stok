-- SwiftStock sentetik ornek veri: katalog, tedarikciler + acilis bakiyeleri (kullanici gerektirmez)
insert into public.warehouses(code, name) values ('ANA', 'Ana Depo'), ('BOA', 'Bakım-Onarım Ara Deposu');

insert into public.locations(warehouse_id, code, description)
select w.id, v.code, v.d from public.warehouses w
join (values ('ANA','A-01-01','Baglanti elemanlari rafi'),('ANA','A-01-02','Rulman rafi'),('ANA','A-02-01','Sivi ve sarf malzeme rafi'),
             ('BOA','B-01-01','Bakim-onarim rafi 1'),('BOA','B-01-02','Bakim-onarim rafi 2'),
             ('ANA','A-01-03','Rulman rafi 2'),('ANA','A-02-02','Yag ve gres rafi'),('ANA','A-03-01','Elektrik malzeme rafi'),('ANA','A-03-02','Kayis ve filtre rafi'),
             ('BOA','B-01-03','Yedek parca rafi'),('BOA','B-02-01','El aletleri rafi')) v(wc, code, d) on w.code = v.wc;

insert into public.products(sku, name, description, base_unit, allow_decimal, critical_level, barcode) values
  ('RLM-6204',  'Rulman 6204',        'Derin oluklu bilyali rulman, 20x47x14 mm, 2RS contali',       'adet', false, 40,  '8690000000012'),
  ('RLM-6205',  'Rulman 6205',        'Derin oluklu bilyali rulman, 25x52x15 mm, 2RS contali',       'adet', false, 40,  '8690000000029'),
  ('YAG-HID46', 'Hidrolik Yağ',       'HLP 46 hidrolik sistem yagi (pres ve tezgah hidrolikleri)',   'lt',   true,  250, '8690000000036'),
  ('CIV-M10',   'Cıvata M10',         'M10x40 galvaniz altikose civata, 8.8 kalite',                 'adet', false, 500, '8690000000043'),
  ('SMN-M10',   'Somun M10',          'M10 galvaniz altikose somun, 8 kalite',                       'adet', false, 500, '8690000000050'),
  ('BAG-ELM',   'Bağlantı Elemanı',   'Karisik baglanti seti (kelepce, mafsal, pim) bakim kiti',     'adet', false, 150, '8690000000067'),
  ('RLM-6206',  'Rulman 6206',        'Derin oluklu bilyali rulman, 30x62x16 mm, 2RS contali',       'adet', false, 40,  '8690000000074'),
  ('RLM-6305',  'Rulman 6305',        'Derin oluklu bilyali rulman, 25x62x17 mm, agir hizmet',       'adet', false, 30,  '8690000000081'),
  ('YAG-MOT1540','Motor Yağı 15W-40', 'Dizel motor yagi 15W-40, CI-4',                               'lt',   true,  200, '8690000000098'),
  ('GRS-EP2',   'Gres EP2',           'Lityum bazli EP2 genel amacli rulman gresi',                  'kg',   true,  30,  '8690000000104'),
  ('CIV-M8',    'Cıvata M8',          'M8x30 galvaniz altikose civata, 8.8 kalite',                  'adet', false, 500, '8690000000111'),
  ('CIV-M12',   'Cıvata M12',         'M12x50 galvaniz altikose civata, 8.8 kalite',                 'adet', false, 300, '8690000000128'),
  ('PUL-M10',   'Pul M10',            'M10 duz galvaniz pul',                                        'adet', false, 800, '8690000000135'),
  ('KYS-B52',   'V Kayış B-52',       'B kesit V kayis, 52 inc (1321 mm)',                           'adet', false, 15,  '8690000000142'),
  ('ELK-SIG16', 'Sigorta 16A',        '16A otomat sigorta, tek kutuplu, C egrisi',                   'adet', false, 50,  '8690000000159'),
  ('ELK-KBL25', 'Kablo 2.5 mm²',      'NYA 2.5 mm² tek damar kablo',                                 'mt',   true,  200, '8690000000166'),
  ('CNT-ORING', 'O-Ring Seti',        'NBR O-ring karisik olcu seti (382 parca)',                    'adet', false, 25,  '8690000000173'),
  ('FLT-HID10', 'Hidrolik Filtre',    'Donus hatti hidrolik yag filtresi, 10 mikron',                'adet', false, 10,  '8690000000180'),
  ('ELD-ANH',   'Anahtar Takımı',     '12 parca birlesik (yildiz-agiz) anahtar takimi',              'adet', false, 5,   '8690000000197'),
  ('KSC-M10',   'Matkap Ucu 10 mm',   'HSS metal matkap ucu, 10 mm',                                 'adet', false, 20,  '8690000000203');

insert into public.product_units(product_id, unit, factor)
select p.id, u.unit, u.factor from public.products p join (values
  ('RLM-6204','koli',20),('RLM-6205','koli',20),('YAG-HID46','varil',200),('YAG-HID46','bidon',20),
  ('CIV-M10','koli',100),('SMN-M10','koli',100),('BAG-ELM','koli',50),
  ('RLM-6206','koli',20),('RLM-6305','koli',10),('YAG-MOT1540','varil',200),('YAG-MOT1540','bidon',20),('GRS-EP2','kova',15),('CIV-M8','koli',100),('CIV-M12','koli',50),
  ('PUL-M10','koli',200),('KYS-B52','koli',10),('ELK-SIG16','koli',25),('ELK-KBL25','makara',100),('CNT-ORING','koli',10),('FLT-HID10','koli',5),('KSC-M10','koli',10)) u(sku, unit, factor) on p.sku = u.sku;

create temp table _open(sku text, loc text, qty numeric);
insert into _open values
  ('CIV-M10','A-01-01',1350),('SMN-M10','A-01-01',400),('BAG-ELM','A-01-01',90),
  ('RLM-6204','A-01-02',40),('RLM-6205','A-01-02',47),
  ('YAG-HID46','A-02-01',100),
  ('RLM-6204','B-01-01',20),('CIV-M10','B-01-01',100),
  ('YAG-HID46','B-01-02',120),('BAG-ELM','B-01-02',30),
  ('RLM-6206','A-01-03',80),('RLM-6305','A-01-03',35),('YAG-MOT1540','A-02-02',320),('GRS-EP2','A-02-02',45),
  ('CIV-M8','A-01-01',900),('CIV-M12','A-01-01',420),('PUL-M10','A-01-01',1200),
  ('ELK-SIG16','A-03-01',120),('ELK-KBL25','A-03-01',450),('KYS-B52','A-03-02',20),('FLT-HID10','A-03-02',6),
  ('CNT-ORING','B-01-03',30),('FLT-HID10','B-01-03',8),('RLM-6206','B-01-03',15),('ELD-ANH','B-02-01',8),('KSC-M10','B-02-01',40),('GRS-EP2','B-01-03',12);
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
