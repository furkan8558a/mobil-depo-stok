-- =====================================================================
-- Mobil Depo ve Stok Takip Sistemi - Veritabanı Şeması (PostgreSQL / Supabase)
-- CENG 409 Dönem Projesi
--
-- Tasarım ilkeleri:
--  1) Stok değiştiren TÜM işlemler yalnızca rpc_* fonksiyonlarından geçer.
--     İstemci (tarayıcı) stok/hareket tablolarına doğrudan yazamaz (RLS: yazma politikası YOK).
--  2) Her fonksiyon: kimlik -> rol -> depo yetkisi -> idempotency -> doğrulama -> yazma sırasıyla çalışır.
--  3) Stok satırı SELECT ... FOR UPDATE ile kilitlenir; negatif stok ayrıca CHECK ile engellenir.
--  4) stock_transactions değiştirilemez (append-only) - tetikleyici ile korunur.
--  5) Hiçbir gizli/service-role anahtarı gerekmez; istemci yalnızca anon/publishable anahtar kullanır.
-- =====================================================================

-- ---------- TABLOLAR ----------

create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text        not null default '',
  email       text,
  role        text        not null default 'personel' check (role in ('personel','sorumlu','satin_alma','yonetici')),
  department  text,
  is_active   boolean     not null default false,   -- guvenli varsayilan: yeni hesap sorumlu etkinlestirene kadar PASIF
  created_at  timestamptz not null default now()
);

create table public.warehouses (
  id        uuid primary key default gen_random_uuid(),
  code      text unique not null check (code ~ '^[A-Z0-9-]{2,20}$'),
  name      text not null,
  is_active boolean not null default true
);

create table public.locations (
  id           uuid primary key default gen_random_uuid(),
  warehouse_id uuid not null references public.warehouses(id),
  code         text not null check (code ~ '^[A-Z0-9-]{2,20}$'),
  description  text,
  is_active    boolean not null default true,
  unique (warehouse_id, code)
);

create table public.user_warehouses (
  user_id      uuid not null references public.profiles(id) on delete cascade,
  warehouse_id uuid not null references public.warehouses(id),
  primary key (user_id, warehouse_id)
);

create table public.products (
  id             uuid primary key default gen_random_uuid(),
  sku            text unique not null check (sku ~ '^[A-Z0-9-]{3,30}$'),
  name           text not null check (length(trim(name)) > 0),
  description    text,
  base_unit      text not null check (length(trim(base_unit)) > 0),
  allow_decimal  boolean not null default false,
  critical_level numeric(14,3) not null default 0 check (critical_level >= 0),
  barcode        text unique,
  is_active      boolean not null default true,
  created_at     timestamptz not null default now()
);

-- Ürüne özgü alternatif birimler (koli, varil, palet ...). factor = 1 alternatif birim kaç temel birimdir.
create table public.product_units (
  product_id uuid not null references public.products(id) on delete cascade,
  unit       text not null,
  factor     numeric(14,3) not null check (factor > 0),
  primary key (product_id, unit)
);

create table public.stock (
  product_id uuid not null references public.products(id),
  location_id uuid not null references public.locations(id),
  quantity   numeric(14,3) not null default 0 check (quantity >= 0),   -- negatif stok veritabanı düzeyinde yasak
  updated_at timestamptz not null default now(),
  primary key (product_id, location_id)
);

-- Depolar arasi transfer: 5 asamali surec. Stok yalnizca 'sevkiyatta' (kaynak azalir) ve 'teslim_alindi' (hedef artar) asamalarinda degisir.
create table public.transfers (
  id               uuid primary key default gen_random_uuid(),
  transfer_no      bigint generated always as identity unique,   -- gorunen transfer numarasi (TR-0001)
  product_id       uuid not null references public.products(id),
  from_location_id uuid not null references public.locations(id),
  to_location_id   uuid not null references public.locations(id),
  quantity         numeric(14,3) not null check (quantity > 0),       -- temel birim cinsinden
  status           text not null default 'talep'
                   check (status in ('talep','onaylandi','hazirlaniyor','sevkiyatta','teslim_alindi','iptal')),
  reason           text not null default 'diger'
                   check (reason in ('bakim_ihtiyaci','acil_ariza','stok_dengeleme','iade','diger')),
  requested_date   date not null default current_date,
  created_by       uuid not null references public.profiles(id),
  created_at       timestamptz not null default now(),
  received_by      uuid references public.profiles(id),
  received_at      timestamptz,
  received_location_id uuid references public.locations(id),   -- teslim alinan raf (hedef depo icinde, teslimde secilir)
  cancel_reason    text,
  note             text,
  check (from_location_id <> to_location_id)
);

-- Her asamanin tarihi ve islemi yapan kullanici (ilerleme gostergesi bu tablodan beslenir)
create table public.transfer_events (
  id          uuid primary key default gen_random_uuid(),
  seq         bigint generated always as identity,          -- ayni islemde olusan olaylarin sirasi
  transfer_id uuid not null references public.transfers(id) on delete cascade,
  status      text not null,
  user_id     uuid references public.profiles(id),
  at          timestamptz not null default now(),
  note        text
);
create index ix_trev_transfer on public.transfer_events(transfer_id, seq);

-- Tedarikciler (satin alma modulu)
create table public.suppliers (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (length(trim(name)) > 0),
  contact_person text,
  phone          text,
  email          text,
  address        text,
  is_active      boolean not null default true,
  created_by     uuid references public.profiles(id),
  created_at     timestamptz not null default now()
);
create unique index ux_supplier_name on public.suppliers(lower(name));

-- Satin alma talebi: 8 asamali surec. Depolar arasi transferden TAMAMEN bagimsizdir. Stok yalnizca mal kabulde artar.
create table public.purchase_requests (
  id             uuid primary key default gen_random_uuid(),
  request_no     bigint generated always as identity unique,    -- SA-0001
  product_id     uuid not null references public.products(id),
  quantity       numeric(14,3) not null check (quantity > 0),   -- temel birim
  entered_qty    numeric(14,3) not null,
  entered_unit   text not null,
  reason         text not null check (length(trim(reason)) >= 3),
  priority       text not null default 'normal' check (priority in ('dusuk','normal','yuksek','acil')),
  requested_date date not null default current_date,
  needed_date    date,
  department     text,
  description    text,
  status         text not null default 'talep' check (status in
                   ('talep','onaylandi','tedarikci_secildi','siparis_olusturuldu','siparis_verildi',
                    'teslimat_bekleniyor','mal_kabul','tamamlandi','iptal')),
  supplier_id    uuid references public.suppliers(id),
  cancel_reason  text,
  created_by     uuid not null references public.profiles(id),
  created_at     timestamptz not null default now()
);

create table public.purchase_events (
  id         uuid primary key default gen_random_uuid(),
  seq        bigint generated always as identity,
  request_id uuid not null references public.purchase_requests(id) on delete cascade,
  status     text not null,
  user_id    uuid references public.profiles(id),
  at         timestamptz not null default now(),
  note       text
);
create index ix_pev_request on public.purchase_events(request_id, seq);

create table public.supplier_quotes (
  id            uuid primary key default gen_random_uuid(),
  request_id    uuid not null references public.purchase_requests(id) on delete cascade,
  supplier_id   uuid not null references public.suppliers(id),
  unit_price    numeric(14,2) not null check (unit_price > 0),
  delivery_days integer not null check (delivery_days >= 0 and delivery_days <= 365),
  note          text,
  is_selected   boolean not null default false,
  created_by    uuid references public.profiles(id),
  created_at    timestamptz not null default now(),
  unique (request_id, supplier_id)
);

create table public.purchase_orders (
  id            uuid primary key default gen_random_uuid(),
  order_no      bigint generated always as identity unique,     -- SP-0001
  request_id    uuid not null unique references public.purchase_requests(id),
  supplier_id   uuid not null references public.suppliers(id),
  quantity      numeric(14,3) not null check (quantity > 0),
  unit_price    numeric(14,2) not null check (unit_price > 0),
  total_price   numeric(16,2) generated always as (quantity * unit_price) stored,
  order_date    date not null default current_date,
  expected_date date not null,
  description   text,
  created_by    uuid references public.profiles(id),
  updated_by    uuid references public.profiles(id),
  updated_at    timestamptz not null default now(),
  created_at    timestamptz not null default now()
);

create table public.goods_receipts (
  id            uuid primary key default gen_random_uuid(),
  request_id    uuid not null unique references public.purchase_requests(id),
  product_id    uuid not null references public.products(id),
  location_id   uuid not null references public.locations(id),
  ordered_qty   numeric(14,3) not null,
  received_qty  numeric(14,3) not null check (received_qty >= 0),
  damaged_qty   numeric(14,3) not null default 0 check (damaged_qty >= 0),
  accepted_qty  numeric(14,3) not null check (accepted_qty >= 0),    -- stoga eklenen = teslim alinan - hasarli
  received_date date not null default current_date,
  note          text,
  received_by   uuid not null references public.profiles(id),
  received_at   timestamptz not null default now(),
  approved_by   uuid references public.profiles(id),
  approved_at   timestamptz,
  check (damaged_qty <= received_qty)
);

-- Ayni anahtarla tekrar gonderilen (stok hareketi uretmeyen) islemleri tekilleştirir
create table public.idem_keys (
  user_id      uuid not null,
  key          text not null,
  request_hash text not null,
  result       jsonb not null,
  created_at   timestamptz not null default now(),
  primary key (user_id, key)
);

create table public.stock_transactions (
  id              uuid primary key default gen_random_uuid(),
  tx_type         text not null check (tx_type in
                    ('acilis','giris','cikis','transfer_cikis','transfer_giris','transfer_iade','sayim_duzeltme','mal_kabul')),
  product_id      uuid not null references public.products(id),
  location_id     uuid not null references public.locations(id),
  delta           numeric(14,3) not null,            -- işaretli değişim (temel birim)
  entered_qty     numeric(14,3),                     -- kullanıcının girdiği miktar
  entered_unit    text,                              -- kullanıcının girdiği birim
  balance_after   numeric(14,3) not null check (balance_after >= 0),
  transfer_id     uuid references public.transfers(id),
  purchase_id     uuid references public.purchase_requests(id),
  note            text,
  reason_code     text check (reason_code is null or reason_code in ('is_emri_ariza','tuketim','fire_hurda','numune','diger')),   -- stok CIKISI nedeni (zorunlu)
  user_id         uuid references public.profiles(id),
  idempotency_key text,
  request_hash    text,                              -- ayni anahtarla FARKLI icerik gonderilmesini yakalar
  created_at      timestamptz not null default now(),
  check (user_id is not null or tx_type = 'acilis')
);
create unique index ux_tx_idem on public.stock_transactions(user_id, idempotency_key) where idempotency_key is not null;
create index ix_tx_product on public.stock_transactions(product_id, created_at desc);
create index ix_tx_user on public.stock_transactions(user_id, created_at desc);

create table public.stock_counts (
  id             uuid primary key default gen_random_uuid(),
  product_id     uuid not null references public.products(id),
  location_id    uuid not null references public.locations(id),
  system_qty     numeric(14,3) not null,
  counted_qty    numeric(14,3) not null check (counted_qty >= 0),
  diff           numeric(14,3) not null,
  reason         text,
  transaction_id uuid references public.stock_transactions(id),
  user_id        uuid not null references public.profiles(id),
  created_at     timestamptz not null default now()
);

-- Hareket kayıtları değiştirilemez / silinemez (denetim izi)
create function public.trg_tx_immutable() returns trigger language plpgsql as $$
begin
  raise exception 'E_IMMUTABLE: stok hareket kayitlari degistirilemez veya silinemez.';
end $$;
create trigger tx_no_update_delete before update or delete on public.stock_transactions
  for each row execute function public.trg_tx_immutable();
create trigger trev_immutable before update or delete on public.transfer_events
  for each row execute function public.trg_tx_immutable();
create trigger pev_immutable before update or delete on public.purchase_events
  for each row execute function public.trg_tx_immutable();

-- Yeni Supabase kullanıcısı -> profil (rol HER ZAMAN 'personel', hesap PASIF; kullanıcı kontrollü metadata'dan rol ALINMAZ)
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles(id, full_name, email) values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''), new.email);
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- YARDIMCI FONKSİYONLAR (yetki) ----------

create function public.app_role() returns text language sql stable security definer set search_path = public as $$
  -- 2FA acik (dogrulanmis TOTP faktoru var) ise oturum aal2 (kod girilmis) olmadan rol DONMEZ:
  -- sifre dogru olsa bile kod girilmeden hicbir veri/islem yetkisi verilmez (arayuz atlansa da DB engeller).
  select role from public.profiles where id = auth.uid() and is_active
    and ( coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
          or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified') )
$$;

create function public.can_use_warehouse(p_wh uuid) returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.is_active
      and (p.role in ('sorumlu','yonetici') or exists (
            select 1 from public.user_warehouses uw where uw.user_id = p.id and uw.warehouse_id = p_wh))
  )
$$;

-- Sorumlu ve yonetici: okuma yetkisi tum depolarda ("gozetici" roller)
create function public.is_overseer() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.app_role() in ('sorumlu','yonetici'), false)
$$;

-- Satin alma personeli: stoklari TUM depolarda yalniz OKUR (islem yapamaz, can_use_warehouse'a dahil degildir)
create function public.is_buyer() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.app_role() = 'satin_alma', false)
$$;
-- Stok/kritik stok gorunumlerini tum depolar icin gorebilenler
create function public.can_view_all_stock() returns boolean language sql stable security definer set search_path = public as $$
  select coalesce(public.app_role() in ('sorumlu','yonetici','satin_alma'), false)
$$;

-- Gorunen ad: personelin baska personelin ADINI (islemini degil) gorebilmesi icin (ornegin transferi kimin baslattigi)
create function public.display_name(p_user uuid) returns text language sql stable security definer set search_path = public as $$
  select full_name from public.profiles where id = p_user
$$;

create function public.can_use_location(p_loc uuid) returns boolean language sql stable security definer set search_path = public as $$
  select public.can_use_warehouse((select warehouse_id from public.locations where id = p_loc))
$$;
create function public.can_read_location(p_loc uuid) returns boolean language sql stable security definer set search_path = public as $$
  select public.can_use_location(p_loc) or public.is_buyer()
$$;

-- ---------- İÇ FONKSİYONLAR ----------

-- Hata kodu biçimi: 'E_KOD: Türkçe açıklama' (istemci ilk kısmı kod olarak ayrıştırır)

create function public._require_user() returns text language plpgsql stable security definer set search_path = public as $$
declare v_role text;
begin
  v_role := public.app_role();
  if v_role is null then
    raise exception 'E_UNAUTHENTICATED: Oturum yok veya kullanici pasif.';
  end if;
  return v_role;
end $$;

create function public._require_role(p_role text) returns void language plpgsql stable security definer set search_path = public as $$
declare v_role text;
begin
  v_role := public._require_user();
  if v_role <> p_role then
    raise exception 'E_FORBIDDEN_ROLE: Bu islem yalnizca % tarafindan yapilabilir.',
      case p_role when 'personel' then 'depo personeli' when 'sorumlu' then 'depo sorumlusu'
                  when 'satin_alma' then 'satin alma personeli' else 'yonetici' end;
  end if;
end $$;

-- Birden fazla rolden biri gerekli
create function public._require_any(p_roles text[]) returns text language plpgsql stable security definer set search_path = public as $$
declare v_role text;
begin
  v_role := public._require_user();
  if not (v_role = any(p_roles)) then
    raise exception 'E_FORBIDDEN_ROLE: Bu islemi rolunuz yapamaz.';
  end if;
  return v_role;
end $$;

-- Konum bilgisi: depo id; yoksa/pasifse hata
create function public._loc_wh(p_loc uuid) returns uuid language plpgsql stable security definer set search_path = public as $$
declare v_wh uuid; v_a boolean;
begin
  select l.warehouse_id, (l.is_active and w.is_active) into v_wh, v_a
    from public.locations l join public.warehouses w on w.id = l.warehouse_id where l.id = p_loc;
  if v_wh is null then raise exception 'E_LOCATION_NOT_FOUND: Raf/konum bulunamadi.'; end if;
  if not v_a then raise exception 'E_LOCATION_INACTIVE: Raf veya depo pasif durumda.'; end if;
  return v_wh;
end $$;

-- Idempotency (stok hareketi uretmeyen islemler icin): ayni kullanici + anahtar -> onceki sonuc
create function public._idem2_begin(p_key text, p_hash text) returns jsonb language plpgsql security definer set search_path = public as $$
declare v_res jsonb; v_old text;
begin
  if p_key is null or length(trim(p_key)) < 8 then
    raise exception 'E_BAD_KEY: Islem anahtari (idempotency key) en az 8 karakter olmalidir.';
  end if;
  perform pg_advisory_xact_lock(hashtext('i2:' || auth.uid()::text || ':' || p_key));
  select result, request_hash into v_res, v_old from public.idem_keys where user_id = auth.uid() and key = p_key;
  if v_old is not null and v_old is distinct from p_hash then
    raise exception 'E_KEY_REUSED: Bu islem anahtari daha once FARKLI bir islem icin kullanilmis. Sayfayi yenileyip yeni islem baslatin.';
  end if;
  if v_old is not null then return v_res || jsonb_build_object('duplicate', true); end if;
  return null;
end $$;
create function public._idem2_end(p_key text, p_hash text, p_res jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  insert into public.idem_keys(user_id, key, request_hash, result) values (auth.uid(), p_key, p_hash, p_res);
  return p_res;
end $$;

create function public._tr_event(p_id uuid, p_status text, p_note text default null) returns void
language sql security definer set search_path = public as $$
  insert into public.transfer_events(transfer_id, status, user_id, note) values (p_id, p_status, auth.uid(), nullif(trim(p_note), ''));
$$;
create function public._pr_event(p_id uuid, p_status text, p_note text default null) returns void
language sql security definer set search_path = public as $$
  insert into public.purchase_events(request_id, status, user_id, note) values (p_id, p_status, auth.uid(), nullif(trim(p_note), ''));
$$;

create function public._require_warehouse_access(p_loc uuid) returns uuid language plpgsql stable security definer set search_path = public as $$
declare v_wh uuid; v_loc_active boolean; v_wh_active boolean;
begin
  select l.warehouse_id, l.is_active, w.is_active into v_wh, v_loc_active, v_wh_active
    from public.locations l join public.warehouses w on w.id = l.warehouse_id where l.id = p_loc;
  if v_wh is null then raise exception 'E_LOCATION_NOT_FOUND: Raf/konum bulunamadi.'; end if;
  if not (v_loc_active and v_wh_active) then raise exception 'E_LOCATION_INACTIVE: Raf veya depo pasif durumda.'; end if;
  if not public.can_use_warehouse(v_wh) then
    raise exception 'E_FORBIDDEN_WAREHOUSE: Bu depoda islem yapma yetkiniz yok.';
  end if;
  return v_wh;
end $$;

-- Girilen miktari temel birime cevirir ve dogrular (birim, ondalik, aralik)
create function public._to_base(p_product uuid, p_qty numeric, p_unit text) returns numeric
language plpgsql stable security definer set search_path = public as $$
declare v public.products%rowtype; v_f numeric; v_base numeric;
begin
  select * into v from public.products where id = p_product;
  if not found or not v.is_active then
    raise exception 'E_PRODUCT_NOT_FOUND: Urun bulunamadi veya pasif.';
  end if;
  if p_qty is null or p_qty <= 0 then
    raise exception 'E_BAD_QTY: Miktar sifirdan buyuk olmalidir.';
  end if;
  if p_qty > 1000000 then
    raise exception 'E_BAD_QTY: Miktar makul sinirin (1.000.000) ustunde; yazim hatasi olabilir.';
  end if;
  if p_unit is not distinct from v.base_unit then
    v_f := 1;
  else
    select factor into v_f from public.product_units where product_id = p_product and unit = p_unit;
    if v_f is null then
      raise exception 'E_BAD_UNIT: % urunu icin "%" birimi tanimli degil (temel birim: %).', v.sku, p_unit, v.base_unit;
    end if;
  end if;
  v_base := p_qty * v_f;
  if not v.allow_decimal and v_base <> trunc(v_base) then
    raise exception 'E_BAD_QTY: % urunu icin kesirli miktar girilemez.', v.sku;
  end if;
  return v_base;
end $$;

-- Ayni kullanici + ayni anahtar: ayni anda gelen istekler seri hale getirilir; onceki sonuc varsa dondurulur.
create function public._idem_begin(p_key text, p_hash text) returns jsonb language plpgsql security definer set search_path = public as $$
declare v jsonb; v_old text; v_found boolean := false;
begin
  if p_key is null or length(trim(p_key)) < 8 then
    raise exception 'E_BAD_KEY: Islem anahtari (idempotency key) en az 8 karakter olmalidir.';
  end if;
  perform pg_advisory_xact_lock(hashtext(auth.uid()::text || ':' || p_key));
  select jsonb_build_object('ok', true, 'duplicate', true, 'transaction_id', t.id,
                            'balance_after', t.balance_after, 'transfer_id', t.transfer_id), t.request_hash, true
    into v, v_old, v_found
    from public.stock_transactions t
   where t.user_id = auth.uid() and t.idempotency_key = p_key
   order by t.created_at limit 1;
  if v_found and v_old is distinct from p_hash then
    raise exception 'E_KEY_REUSED: Bu islem anahtari daha once FARKLI bir islem icin kullanilmis. Sayfayi yenileyip yeni islem baslatin.';
  end if;
  return v;   -- null ise yeni islem
end $$;

-- Tek noktadan stok hareketi: kilitle -> kontrol et -> guncelle -> kayit at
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

-- ---------- ISTEMCIYE ACIK ISLEMLER (RPC) ----------

create function public.rpc_stock_in(p_product uuid, p_location uuid, p_qty numeric, p_unit text,
                                    p_key text, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_dup jsonb; v_base numeric; v_h text;
begin
  perform public._require_role('personel');
  perform public._require_warehouse_access(p_location);
  v_h := md5(concat_ws('|', 'in', p_product, p_location, p_qty, p_unit));
  v_dup := public._idem_begin(p_key, v_h);  if v_dup is not null then return v_dup; end if;
  v_base := public._to_base(p_product, p_qty, p_unit);
  return public._move('giris', p_product, p_location, v_base, p_qty, p_unit, p_note, p_key, null, v_h);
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

-- ---------- DEPOLAR ARASI TRANSFER (5 asama) ----------
-- talep -> onaylandi -> hazirlaniyor -> sevkiyatta -> teslim_alindi   (iptal: yalniz sorumlu)
-- Stok: talep/onay/hazirlik asamalarinda DEGISMEZ; 'sevkiyatta' olunca kaynak raftan duser (transferdeki stok),
--       'teslim_alindi' olunca hedef rafa eklenir. Ayni urun ayni anda iki depoda sayilmaz.

create function public._tr_label(p_no bigint) returns text language sql immutable as $$ select 'TR-' || lpad(p_no::text, 4, '0') $$;

create function public.rpc_transfer_request(p_product uuid, p_from uuid, p_to uuid, p_qty numeric, p_unit text,
                                            p_reason text, p_note text, p_requested date, p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_role text; v_wf uuid; v_wt uuid; v_base numeric; v_tid uuid; v_no bigint; v_h text; v_dup jsonb; v_have numeric; v_res jsonb;
begin
  v_role := public._require_any(array['personel','sorumlu']);
  v_wf := public._loc_wh(p_from);
  v_wt := public._loc_wh(p_to);
  if v_role = 'personel' and not (public.can_use_warehouse(v_wf) or public.can_use_warehouse(v_wt)) then
    raise exception 'E_FORBIDDEN_WAREHOUSE: Yalnizca yetkili oldugunuz depoyu iceren transfer talep edebilirsiniz.';
  end if;
  if v_wf = v_wt then raise exception 'E_SAME_WAREHOUSE: Kaynak ve hedef depo ayni olamaz (depolar arasi transfer).'; end if;
  if p_reason is null or p_reason not in ('bakim_ihtiyaci','acil_ariza','stok_dengeleme','iade','diger') then
    raise exception 'E_BAD_REASON: Gecerli bir transfer nedeni secin.';
  end if;
  v_h := md5(concat_ws('|', 'trreq', p_product, p_from, p_to, p_qty, p_unit, p_reason, p_requested));
  v_dup := public._idem2_begin(p_key, v_h);  if v_dup is not null then return v_dup; end if;
  v_base := public._to_base(p_product, p_qty, p_unit);
  select coalesce((select quantity from public.stock where product_id = p_product and location_id = p_from), 0) into v_have;
  if v_base > v_have then
    raise exception 'E_INSUFFICIENT_STOCK: Kaynak rafta mevcut: %, istenen: %.', trim_scale(v_have), trim_scale(v_base);
  end if;
  insert into public.transfers(product_id, from_location_id, to_location_id, quantity, reason, requested_date, created_by, note)
    values (p_product, p_from, p_to, v_base, p_reason, coalesce(p_requested, current_date), auth.uid(), nullif(trim(p_note), ''))
    returning id, transfer_no into v_tid, v_no;
  perform public._tr_event(v_tid, 'talep', p_note);
  v_res := jsonb_build_object('ok', true, 'duplicate', false, 'transfer_id', v_tid, 'transfer_no', v_no);
  return public._idem2_end(p_key, v_h, v_res);
end $$;

-- Ortak asama gecisi: kilitle, mevcut asamayi dogrula; zaten hedef asamadaysa tekrar islemez (cift tiklama guvenli)
create function public._tr_lock(p_id uuid, p_expect text, p_target text) returns public.transfers
language plpgsql security definer set search_path = public as $$
declare t public.transfers%rowtype;
begin
  select * into t from public.transfers where id = p_id for update;
  if not found then raise exception 'E_TRANSFER_NOT_FOUND: Transfer kaydi bulunamadi.'; end if;
  if t.status = 'iptal' then raise exception 'E_TRANSFER_CLOSED: Bu transfer iptal edilmis.'; end if;
  if t.status = p_target then return t; end if;       -- cagiran 'duplicate' dondurur
  if t.status <> p_expect then
    raise exception 'E_BAD_STATE: Transfer su an "%" asamasinda; bu islem bu asamada yapilamaz.', t.status;
  end if;
  return t;
end $$;

create function public.rpc_transfer_approve(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.transfers%rowtype;
begin
  perform public._require_role('sorumlu');
  t := public._tr_lock(p_id, 'talep', 'onaylandi');
  if t.status = 'onaylandi' then return jsonb_build_object('ok', true, 'duplicate', true, 'transfer_id', t.id); end if;
  update public.transfers set status = 'onaylandi' where id = t.id;
  perform public._tr_event(t.id, 'onaylandi');
  return jsonb_build_object('ok', true, 'duplicate', false, 'transfer_id', t.id);
end $$;

create function public.rpc_transfer_prepare(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.transfers%rowtype;
begin
  perform public._require_role('personel');
  t := public._tr_lock(p_id, 'onaylandi', 'hazirlaniyor');
  if not public.can_use_warehouse((select warehouse_id from public.locations where id = t.from_location_id)) then
    raise exception 'E_FORBIDDEN_WAREHOUSE: Transferi kaynak depo personeli hazirlayabilir.';
  end if;
  if t.status = 'hazirlaniyor' then return jsonb_build_object('ok', true, 'duplicate', true, 'transfer_id', t.id); end if;
  update public.transfers set status = 'hazirlaniyor' where id = t.id;
  perform public._tr_event(t.id, 'hazirlaniyor');
  return jsonb_build_object('ok', true, 'duplicate', false, 'transfer_id', t.id);
end $$;

-- Sevkiyata cikar: urun fiziksel olarak kaynak depodan cikti -> kaynak stok azalir
create function public.rpc_transfer_ship(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.transfers%rowtype; v_res jsonb;
begin
  perform public._require_role('personel');
  t := public._tr_lock(p_id, 'hazirlaniyor', 'sevkiyatta');
  if not public.can_use_warehouse((select warehouse_id from public.locations where id = t.from_location_id)) then
    raise exception 'E_FORBIDDEN_WAREHOUSE: Transferi kaynak depo personeli sevkiyata cikarabilir.';
  end if;
  if t.status = 'sevkiyatta' then return jsonb_build_object('ok', true, 'duplicate', true, 'transfer_id', t.id); end if;
  update public.transfers set status = 'sevkiyatta' where id = t.id;
  v_res := public._move('transfer_cikis', t.product_id, t.from_location_id, -t.quantity, null, null,
                        public._tr_label(t.transfer_no) || ' sevkiyata cikti', null, t.id);
  perform public._tr_event(t.id, 'sevkiyatta');
  return v_res || jsonb_build_object('transfer_id', t.id);
end $$;

-- Teslim al: hedef depo personeli; hedef stok artar. Raf teslimde secilir (verilmezse talepteki hedef raf); yalniz hedef depo icindeki aktif raflar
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

-- Iptal: yalnizca sorumlu, gerekce zorunlu. Sevkiyattaysa urun kaynak rafa iade edilir; onceki asamalarda stok zaten degismemistir.
create function public.rpc_transfer_cancel(p_transfer_id uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.transfers%rowtype; v_res jsonb;
begin
  perform public._require_role('sorumlu');
  if p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'E_REASON_REQUIRED: Iptal gerekcesi zorunludur.';
  end if;
  select * into t from public.transfers where id = p_transfer_id for update;
  if not found then raise exception 'E_TRANSFER_NOT_FOUND: Transfer kaydi bulunamadi.'; end if;
  if t.status in ('teslim_alindi','iptal') then
    raise exception 'E_TRANSFER_CLOSED: Tamamlanmis veya iptal edilmis transfer iptal edilemez.';
  end if;
  update public.transfers set status = 'iptal', cancel_reason = trim(p_reason), received_by = auth.uid(), received_at = now()
   where id = t.id;
  if t.status = 'sevkiyatta' then
    v_res := public._move('transfer_iade', t.product_id, t.from_location_id, t.quantity, null, null,
                          public._tr_label(t.transfer_no) || ' iptali: ' || trim(p_reason), null, t.id);
  else
    v_res := jsonb_build_object('ok', true, 'duplicate', false);
  end if;
  perform public._tr_event(t.id, 'iptal', p_reason);
  return v_res || jsonb_build_object('transfer_id', t.id);
end $$;

-- ---------- SATIN ALMA VE SIPARIS (8 asama) ----------
-- talep -> onaylandi -> tedarikci_secildi -> siparis_olusturuldu -> siparis_verildi -> teslimat_bekleniyor -> mal_kabul -> tamamlandi
-- Gorev dagilimi: personel/sorumlu talep acar, sorumlu onaylar, satin alma personeli tedarikci/teklif/siparis yurutur,
-- personel mal kabul yapar (stok BURADA artar), sorumlu mal kabulu onaylayip tamamlar.

create function public._pr_label(p_no bigint) returns text language sql immutable as $$ select 'SA-' || lpad(p_no::text, 4, '0') $$;

-- Urunun TUM depolardaki stogu (satin alma ihtiyacini gormek icin); salt okunur, her aktif rol cagirabilir
create function public.product_stock_all(p_product uuid) returns table(warehouse_code text, warehouse_name text, quantity numeric)
language sql stable security definer set search_path = public as $$
  select w.code, w.name, coalesce(sum(s.quantity), 0)
    from public.warehouses w
    left join public.locations l on l.warehouse_id = w.id
    left join public.stock s on s.location_id = l.id and s.product_id = p_product
   where public.app_role() is not null
   group by w.code, w.name order by w.code
$$;

create function public.rpc_pr_create(p_product uuid, p_qty numeric, p_unit text, p_reason text, p_priority text,
                                     p_needed date, p_department text, p_description text, p_requested date, p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_dep text; v_base numeric; v_id uuid; v_no bigint; v_h text; v_dup jsonb; v_res jsonb;
begin
  perform public._require_any(array['personel','sorumlu']);
  if p_reason is null or length(trim(p_reason)) < 3 then raise exception 'E_REASON_REQUIRED: Talep nedeni zorunludur.'; end if;
  if p_priority is null or p_priority not in ('dusuk','normal','yuksek','acil') then
    raise exception 'E_BAD_PRIORITY: Oncelik: dusuk, normal, yuksek veya acil olmalidir.';
  end if;
  if p_needed is not null and p_needed < coalesce(p_requested, current_date) then
    raise exception 'E_BAD_DATE: Ihtiyac duyulan tarih talep tarihinden once olamaz.';
  end if;
  v_h := md5(concat_ws('|', 'prcreate', p_product, p_qty, p_unit, p_reason, p_priority, p_needed));
  v_dup := public._idem2_begin(p_key, v_h);  if v_dup is not null then return v_dup; end if;
  v_base := public._to_base(p_product, p_qty, p_unit);
  select coalesce(nullif(trim(p_department), ''), department) into v_dep from public.profiles where id = auth.uid();
  insert into public.purchase_requests(product_id, quantity, entered_qty, entered_unit, reason, priority, requested_date,
                                       needed_date, department, description, created_by)
    values (p_product, v_base, p_qty, p_unit, trim(p_reason), p_priority, coalesce(p_requested, current_date),
            p_needed, coalesce(nullif(trim(p_department), ''), v_dep), nullif(trim(p_description), ''), auth.uid())
    returning id, request_no into v_id, v_no;
  perform public._pr_event(v_id, 'talep', p_description);
  v_res := jsonb_build_object('ok', true, 'duplicate', false, 'request_id', v_id, 'request_no', v_no);
  return public._idem2_end(p_key, v_h, v_res);
end $$;

create function public._pr_lock(p_id uuid, p_expect text[], p_target text) returns public.purchase_requests
language plpgsql security definer set search_path = public as $$
declare r public.purchase_requests%rowtype;
begin
  select * into r from public.purchase_requests where id = p_id for update;
  if not found then raise exception 'E_REQUEST_NOT_FOUND: Satin alma talebi bulunamadi.'; end if;
  if r.status = 'iptal' then raise exception 'E_REQUEST_CLOSED: Bu talep iptal edilmis.'; end if;
  if p_target is not null and r.status = p_target then return r; end if;     -- cagiran 'duplicate' dondurur
  if not (r.status = any(p_expect)) then
    raise exception 'E_BAD_STATE: Talep su an "%" asamasinda; bu islem bu asamada yapilamaz.', r.status;
  end if;
  return r;
end $$;

create function public.rpc_pr_approve(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.purchase_requests%rowtype;
begin
  perform public._require_role('sorumlu');
  r := public._pr_lock(p_id, array['talep'], 'onaylandi');
  if r.status = 'onaylandi' then return jsonb_build_object('ok', true, 'duplicate', true, 'request_id', r.id); end if;
  update public.purchase_requests set status = 'onaylandi' where id = r.id;
  perform public._pr_event(r.id, 'onaylandi');
  return jsonb_build_object('ok', true, 'duplicate', false, 'request_id', r.id);
end $$;

create function public.rpc_pr_cancel(p_id uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.purchase_requests%rowtype;
begin
  perform public._require_role('sorumlu');
  if p_reason is null or length(trim(p_reason)) < 3 then raise exception 'E_REASON_REQUIRED: Iptal gerekcesi zorunludur.'; end if;
  r := public._pr_lock(p_id, array['talep','onaylandi','tedarikci_secildi','siparis_olusturuldu'], null);
  update public.purchase_requests set status = 'iptal', cancel_reason = trim(p_reason) where id = r.id;
  perform public._pr_event(r.id, 'iptal', p_reason);
  return jsonb_build_object('ok', true, 'duplicate', false, 'request_id', r.id);
end $$;

-- Tedarikci ekle/duzenle: yalniz satin alma personeli (p_id null ise yeni)
create function public.rpc_supplier_save(p_id uuid, p_name text, p_contact text, p_phone text, p_email text,
                                         p_address text, p_active boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_id uuid;
begin
  perform public._require_role('satin_alma');
  if p_name is null or length(trim(p_name)) < 2 then raise exception 'E_BAD_NAME: Tedarikci adi en az 2 karakter olmalidir.'; end if;
  if p_email is not null and trim(p_email) <> '' and p_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then
    raise exception 'E_BAD_EMAIL: E-posta adresi gecersiz.';
  end if;
  if p_id is null then
    insert into public.suppliers(name, contact_person, phone, email, address, is_active, created_by)
      values (trim(p_name), nullif(trim(p_contact), ''), nullif(trim(p_phone), ''), nullif(trim(p_email), ''), nullif(trim(p_address), ''),
              coalesce(p_active, true), auth.uid()) returning id into v_id;
  else
    update public.suppliers set name = trim(p_name), contact_person = nullif(trim(p_contact), ''), phone = nullif(trim(p_phone), ''),
           email = nullif(trim(p_email), ''), address = nullif(trim(p_address), ''), is_active = coalesce(p_active, is_active)
     where id = p_id returning id into v_id;
    if v_id is null then raise exception 'E_SUPPLIER_NOT_FOUND: Tedarikci bulunamadi.'; end if;
  end if;
  return jsonb_build_object('ok', true, 'supplier_id', v_id);
exception when unique_violation then
  raise exception 'E_SUPPLIER_EXISTS: Bu adla bir tedarikci zaten kayitli.';
end $$;

-- Teklif ekle/guncelle (ayni tedarikci icin tek teklif)
create function public.rpc_quote_add(p_request uuid, p_supplier uuid, p_unit_price numeric, p_delivery_days integer, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.purchase_requests%rowtype; v_id uuid;
begin
  perform public._require_role('satin_alma');
  r := public._pr_lock(p_request, array['onaylandi','tedarikci_secildi'], null);
  if not exists (select 1 from public.suppliers where id = p_supplier and is_active) then
    raise exception 'E_SUPPLIER_NOT_FOUND: Tedarikci bulunamadi veya pasif.';
  end if;
  if p_unit_price is null or p_unit_price <= 0 then raise exception 'E_BAD_PRICE: Birim fiyat sifirdan buyuk olmalidir.'; end if;
  if p_delivery_days is null or p_delivery_days < 0 or p_delivery_days > 365 then
    raise exception 'E_BAD_DATE: Teslimat suresi 0-365 gun arasinda olmalidir.';
  end if;
  insert into public.supplier_quotes(request_id, supplier_id, unit_price, delivery_days, note, created_by)
    values (r.id, p_supplier, p_unit_price, p_delivery_days, nullif(trim(p_note), ''), auth.uid())
    on conflict (request_id, supplier_id) do update set unit_price = excluded.unit_price, delivery_days = excluded.delivery_days,
          note = excluded.note, created_by = auth.uid(), created_at = now()
    returning id into v_id;
  return jsonb_build_object('ok', true, 'quote_id', v_id);
end $$;

create function public.rpc_quote_select(p_quote uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare q public.supplier_quotes%rowtype; r public.purchase_requests%rowtype; v_s text;
begin
  perform public._require_role('satin_alma');
  select * into q from public.supplier_quotes where id = p_quote;
  if not found then raise exception 'E_QUOTE_NOT_FOUND: Teklif bulunamadi.'; end if;
  r := public._pr_lock(q.request_id, array['onaylandi','tedarikci_secildi'], null);
  update public.supplier_quotes set is_selected = (id = q.id) where request_id = r.id;
  update public.purchase_requests set status = 'tedarikci_secildi', supplier_id = q.supplier_id where id = r.id;
  select name into v_s from public.suppliers where id = q.supplier_id;
  perform public._pr_event(r.id, 'tedarikci_secildi', v_s);
  return jsonb_build_object('ok', true, 'duplicate', false, 'request_id', r.id);
end $$;

create function public.rpc_order_create(p_request uuid, p_qty numeric, p_unit_price numeric, p_expected date,
                                        p_order_date date, p_description text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.purchase_requests%rowtype; v_o bigint;
begin
  perform public._require_role('satin_alma');
  r := public._pr_lock(p_request, array['tedarikci_secildi'], 'siparis_olusturuldu');
  if r.status = 'siparis_olusturuldu' then return jsonb_build_object('ok', true, 'duplicate', true, 'request_id', r.id); end if;
  if p_qty is null or p_qty <= 0 or p_qty > 1000000 then raise exception 'E_BAD_QTY: Siparis miktari sifirdan buyuk olmalidir.'; end if;
  if p_unit_price is null or p_unit_price <= 0 then raise exception 'E_BAD_PRICE: Birim fiyat sifirdan buyuk olmalidir.'; end if;
  if p_expected is null or p_expected < coalesce(p_order_date, current_date) then
    raise exception 'E_BAD_DATE: Teslimat tarihi siparis tarihinden once olamaz.';
  end if;
  insert into public.purchase_orders(request_id, supplier_id, quantity, unit_price, order_date, expected_date, description, created_by)
    values (r.id, r.supplier_id, p_qty, p_unit_price, coalesce(p_order_date, current_date), p_expected, nullif(trim(p_description), ''), auth.uid())
    returning order_no into v_o;
  update public.purchase_requests set status = 'siparis_olusturuldu' where id = r.id;
  perform public._pr_event(r.id, 'siparis_olusturuldu');
  return jsonb_build_object('ok', true, 'duplicate', false, 'request_id', r.id, 'order_no', v_o);
end $$;

-- Siparis bilgilerini (tedarikci dahil) mal kabule kadar duzenleme
create function public.rpc_order_update(p_request uuid, p_supplier uuid, p_qty numeric, p_unit_price numeric,
                                        p_expected date, p_description text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.purchase_requests%rowtype; o public.purchase_orders%rowtype;
begin
  perform public._require_role('satin_alma');
  r := public._pr_lock(p_request, array['siparis_olusturuldu','siparis_verildi','teslimat_bekleniyor'], null);
  select * into o from public.purchase_orders where request_id = r.id for update;
  if p_supplier is not null and not exists (select 1 from public.suppliers where id = p_supplier and is_active) then
    raise exception 'E_SUPPLIER_NOT_FOUND: Tedarikci bulunamadi veya pasif.';
  end if;
  if p_qty is null or p_qty <= 0 or p_qty > 1000000 then raise exception 'E_BAD_QTY: Siparis miktari sifirdan buyuk olmalidir.'; end if;
  if p_unit_price is null or p_unit_price <= 0 then raise exception 'E_BAD_PRICE: Birim fiyat sifirdan buyuk olmalidir.'; end if;
  if p_expected is null or p_expected < o.order_date then raise exception 'E_BAD_DATE: Teslimat tarihi siparis tarihinden once olamaz.'; end if;
  update public.purchase_orders set supplier_id = coalesce(p_supplier, supplier_id), quantity = p_qty, unit_price = p_unit_price,
         expected_date = p_expected, description = nullif(trim(p_description), ''), updated_by = auth.uid(), updated_at = now()
   where id = o.id;
  update public.purchase_requests set supplier_id = coalesce(p_supplier, supplier_id) where id = r.id;
  perform public._pr_event(r.id, r.status, 'Siparis bilgileri guncellendi');
  return jsonb_build_object('ok', true, 'request_id', r.id);
end $$;

-- Siparis durumu: olusturuldu -> verildi -> teslimat bekleniyor (yalnizca ileri, sirayla)
create function public.rpc_order_advance(p_request uuid, p_to text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.purchase_requests%rowtype;
begin
  perform public._require_role('satin_alma');
  if p_to not in ('siparis_verildi','teslimat_bekleniyor') then raise exception 'E_BAD_STATE: Gecersiz hedef asama.'; end if;
  r := public._pr_lock(p_request, array[case p_to when 'siparis_verildi' then 'siparis_olusturuldu' else 'siparis_verildi' end], p_to);
  if r.status = p_to then return jsonb_build_object('ok', true, 'duplicate', true, 'request_id', r.id); end if;
  update public.purchase_requests set status = p_to where id = r.id;
  perform public._pr_event(r.id, p_to);
  return jsonb_build_object('ok', true, 'duplicate', false, 'request_id', r.id);
end $$;

-- MAL KABUL: depo personeli fiziksel kontrol yapar; kabul edilen miktar secilen rafa eklenir (stok yalnizca burada artar)
create function public.rpc_goods_receive(p_request uuid, p_location uuid, p_received numeric, p_damaged numeric,
                                         p_received_date date, p_note text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.purchase_requests%rowtype; o public.purchase_orders%rowtype; v_acc numeric; v_res jsonb; v_unit text; v_gr uuid;
begin
  perform public._require_role('personel');
  perform public._require_warehouse_access(p_location);
  r := public._pr_lock(p_request, array['teslimat_bekleniyor'], 'mal_kabul');
  if r.status = 'mal_kabul' then return jsonb_build_object('ok', true, 'duplicate', true, 'request_id', r.id); end if;
  select * into o from public.purchase_orders where request_id = r.id;
  if p_received is null or p_received <= 0 or p_received > 1000000 then
    raise exception 'E_BAD_QTY: Teslim alinan miktar sifirdan buyuk olmalidir.';
  end if;
  if p_damaged is null or p_damaged < 0 or p_damaged > p_received then
    raise exception 'E_BAD_QTY: Hasarli miktar 0 ile teslim alinan miktar arasinda olmalidir.';
  end if;
  v_acc := p_received - coalesce(p_damaged, 0);
  select base_unit into v_unit from public.products where id = r.product_id;
  if not (select allow_decimal from public.products where id = r.product_id) and (p_received <> trunc(p_received) or p_damaged <> trunc(p_damaged)) then
    raise exception 'E_BAD_QTY: Bu urun icin kesirli miktar girilemez.';
  end if;
  insert into public.goods_receipts(request_id, product_id, location_id, ordered_qty, received_qty, damaged_qty, accepted_qty,
                                    received_date, note, received_by)
    values (r.id, r.product_id, p_location, o.quantity, p_received, p_damaged, v_acc, coalesce(p_received_date, current_date),
            nullif(trim(p_note), ''), auth.uid()) returning id into v_gr;
  if v_acc > 0 then
    v_res := public._move('mal_kabul', r.product_id, p_location, v_acc, v_acc, v_unit,
                          public._pr_label(r.request_no) || ' mal kabul', null, null, null, r.id);
  else
    v_res := jsonb_build_object('ok', true, 'duplicate', false);
  end if;
  update public.purchase_requests set status = 'mal_kabul' where id = r.id;
  perform public._pr_event(r.id, 'mal_kabul', p_note);
  return v_res || jsonb_build_object('request_id', r.id);
end $$;

create function public.rpc_receipt_approve(p_request uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r public.purchase_requests%rowtype;
begin
  perform public._require_role('sorumlu');
  r := public._pr_lock(p_request, array['mal_kabul'], 'tamamlandi');
  if r.status = 'tamamlandi' then return jsonb_build_object('ok', true, 'duplicate', true, 'request_id', r.id); end if;
  update public.goods_receipts set approved_by = auth.uid(), approved_at = now() where request_id = r.id;
  update public.purchase_requests set status = 'tamamlandi' where id = r.id;
  perform public._pr_event(r.id, 'tamamlandi');
  return jsonb_build_object('ok', true, 'duplicate', false, 'request_id', r.id);
end $$;

-- Sayim/duzeltme: yalnizca sorumlu; sayilan miktar TEMEL birim cinsindendir.
create function public.rpc_count_adjust(p_product uuid, p_location uuid, p_counted numeric,
                                        p_reason text, p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_dup jsonb; v_sys numeric; v_diff numeric; v_res jsonb; v_tx uuid; p public.products%rowtype; v_h text;
begin
  if public._require_user() <> 'sorumlu' then
    raise exception 'E_FORBIDDEN_ROLE: Sayim duzeltmesi yalnizca depo sorumlusu tarafindan yapilabilir.';
  end if;
  perform public._require_warehouse_access(p_location);
  v_h := md5(concat_ws('|', 'count', p_product, p_location, p_counted));
  v_dup := public._idem_begin(p_key, v_h);  if v_dup is not null then return v_dup; end if;
  select * into p from public.products where id = p_product;
  if not found or not p.is_active then raise exception 'E_PRODUCT_NOT_FOUND: Urun bulunamadi veya pasif.'; end if;
  if p_counted is null or p_counted < 0 or p_counted > 1000000 then
    raise exception 'E_BAD_QTY: Sayilan miktar 0 ile 1.000.000 arasinda olmalidir.';
  end if;
  if not p.allow_decimal and p_counted <> trunc(p_counted) then
    raise exception 'E_BAD_QTY: % urunu icin kesirli miktar girilemez.', p.sku;
  end if;
  insert into public.stock(product_id, location_id, quantity) values (p_product, p_location, 0)
    on conflict (product_id, location_id) do nothing;
  select quantity into v_sys from public.stock where product_id = p_product and location_id = p_location for update;
  v_diff := p_counted - v_sys;
  if v_diff <> 0 and (p_reason is null or length(trim(p_reason)) < 3) then
    raise exception 'E_REASON_REQUIRED: Stok farki icin aciklama (gerekce) zorunludur.';
  end if;
  if v_diff <> 0 then
    v_res := public._move('sayim_duzeltme', p_product, p_location, v_diff, p_counted, p.base_unit,
                          'Sayim duzeltme: ' || trim(p_reason), p_key, null, v_h);
    v_tx := (v_res->>'transaction_id')::uuid;
  else
    v_res := jsonb_build_object('ok', true, 'duplicate', false, 'transaction_id', null, 'balance_after', v_sys);
  end if;
  insert into public.stock_counts(product_id, location_id, system_qty, counted_qty, diff, reason, transaction_id, user_id)
    values (p_product, p_location, v_sys, p_counted, v_diff, nullif(trim(p_reason), ''), v_tx, auth.uid());
  return v_res || jsonb_build_object('system_qty', v_sys, 'diff', v_diff);
end $$;

-- Kullanici yonetimi: YALNIZ yonetici. Hesabi etkinlestirir/pasife alir, rol atar, depo yetkisi verir.
-- Hesap OLUSTURMA istemciden signUp ile yapilir (hesap pasif dogar); bu fonksiyon yetkiyi verir. Gizli anahtar gerekmez.
create function public.rpc_user_set_access(p_user uuid, p_active boolean, p_role text, p_warehouses uuid[], p_department text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public._require_role('yonetici');
  if p_user = auth.uid() then
    raise exception 'E_SELF_LOCKOUT: Kendi hesabinizin rolunu veya durumunu degistiremezsiniz.';
  end if;
  if p_role is null or p_role not in ('personel','sorumlu','satin_alma','yonetici') then
    raise exception 'E_BAD_ROLE: Gecersiz rol.';
  end if;
  if not exists (select 1 from public.profiles where id = p_user) then
    raise exception 'E_USER_NOT_FOUND: Kullanici bulunamadi.';
  end if;
  if exists (select 1 from unnest(coalesce(p_warehouses, '{}'::uuid[])) w where not exists (select 1 from public.warehouses x where x.id = w)) then
    raise exception 'E_LOCATION_NOT_FOUND: Depo bulunamadi.';
  end if;
  update public.profiles set is_active = coalesce(p_active, false), role = p_role,
         department = nullif(trim(p_department), '') where id = p_user;
  delete from public.user_warehouses where user_id = p_user;
  if p_role = 'personel' then
    insert into public.user_warehouses(user_id, warehouse_id) select p_user, w from unnest(coalesce(p_warehouses, '{}'::uuid[])) w;
  end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------- GORUNUMLER (security_invoker: cagiran kullanicinin RLS yetkisiyle calisir) ----------

create view public.v_stock_overview with (security_invoker = true) as
select s.product_id, p.sku, p.name as product_name, p.description, p.base_unit, p.critical_level,
       s.location_id, l.code as location_code, w.id as warehouse_id, w.code as warehouse_code, w.name as warehouse_name,
       s.quantity, s.updated_at
  from public.stock s
  join public.products p on p.id = s.product_id
  join public.locations l on l.id = s.location_id
  join public.warehouses w on w.id = l.warehouse_id;

-- Kritik stok uyarisi: sorumlu, yonetici ve satin alma personeli (tum depolari gorenler)
create view public.v_critical_stock with (security_invoker = true) as
select p.id as product_id, p.sku, p.name, p.base_unit, p.critical_level,
       coalesce(sum(s.quantity), 0) as total_qty
  from public.products p
  left join public.stock s on s.product_id = p.id
 where p.is_active and public.can_view_all_stock()
 group by p.id
having coalesce(sum(s.quantity), 0) <= p.critical_level;

-- Acik transferler: iptal/teslim disindaki tum asamalar
create view public.v_open_transfers with (security_invoker = true) as
select t.id, t.transfer_no, t.status, t.quantity, t.created_at, t.note, t.reason,
       p.sku, p.name as product_name, p.base_unit,
       lf.code as from_code, wf.code as from_warehouse, wf.name as from_warehouse_name,
       lt.code as to_code, wt.code as to_warehouse, wt.name as to_warehouse_name,
       (now() - t.created_at) > interval '24 hours' as is_overdue,
       t.created_by, public.display_name(t.created_by) as started_by
  from public.transfers t
  join public.products p on p.id = t.product_id
  join public.locations lf on lf.id = t.from_location_id join public.warehouses wf on wf.id = lf.warehouse_id
  join public.locations lt on lt.id = t.to_location_id   join public.warehouses wt on wt.id = lt.warehouse_id
 where t.status not in ('teslim_alindi','iptal');

create view public.v_transfers_all with (security_invoker = true) as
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

-- Asama gecmisi (ilerleme gostergesi): hangi asama, ne zaman, kim yapti
create view public.v_transfer_events with (security_invoker = true) as
select e.transfer_id, e.seq, e.status, e.at, e.note, public.display_name(e.user_id) as user_name
  from public.transfer_events e;

-- Transferdeki stok: sevkiyatta olan (kaynaktan cikmis, hedefe henuz girmemis) miktarlar
create view public.v_transit_stock with (security_invoker = true) as
select p.id as product_id, p.sku, p.name as product_name, p.base_unit, sum(t.quantity) as qty, count(*) as transfer_count
  from public.transfers t join public.products p on p.id = t.product_id
 where t.status = 'sevkiyatta'
 group by p.id, p.sku, p.name, p.base_unit;

-- Hareket gecmisi: her hareketin hangi islem (TR-xxxx / SA-xxxx) nedeniyle olustugu gorunur
create view public.v_history with (security_invoker = true) as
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

create view public.v_stock_by_unit with (security_invoker = true) as
select p.base_unit as unit, sum(s.quantity) as total, count(distinct p.id) as item_count
  from public.stock s join public.products p on p.id = s.product_id group by p.base_unit;

create view public.v_stock_by_warehouse with (security_invoker = true) as
select w.code as warehouse_code, w.name as warehouse_name, p.base_unit as unit, sum(s.quantity) as total
  from public.stock s join public.products p on p.id = s.product_id
  join public.locations l on l.id = s.location_id join public.warehouses w on w.id = l.warehouse_id
 group by w.code, w.name, p.base_unit;

create view public.v_daily_movements with (security_invoker = true) as
select (x.created_at at time zone 'Europe/Istanbul')::date as day,
       count(*) filter (where x.tx_type = 'giris') as in_count,
       count(*) filter (where x.tx_type = 'cikis') as out_count
  from public.stock_transactions x
 where x.created_at >= now() - interval '7 days' and x.tx_type in ('giris','cikis')
 group by 1;

create view public.v_report_by_user with (security_invoker = true) as
select coalesce(pr.full_name, 'Sistem') as user_name, x.tx_type, count(*) as op_count
  from public.stock_transactions x left join public.profiles pr on pr.id = x.user_id
 where x.created_at >= now() - interval '30 days'
 group by 1, 2;

-- Satin alma gorunumu: talep + siparis + mal kabul tek satirda
create view public.v_purchase_requests with (security_invoker = true) as
select r.id, r.request_no, r.status, r.quantity, r.entered_qty, r.entered_unit, r.reason, r.priority, r.requested_date, r.needed_date,
       r.department, r.description, r.cancel_reason, r.created_at, r.supplier_id,
       p.id as product_id, p.sku, p.name as product_name, p.base_unit,
       public.display_name(r.created_by) as requester_name, r.created_by,
       sp.name as supplier_name,
       o.order_no, o.quantity as order_qty, o.unit_price, o.total_price, o.order_date, o.expected_date, o.description as order_description,
       g.received_qty, g.damaged_qty, g.accepted_qty, g.received_date, g.ordered_qty,
       (lw.name || ' / ' || lc.code) as receipt_location, public.display_name(g.received_by) as receipt_by,
       public.display_name(g.approved_by) as approved_by_name, g.approved_at,
       (o.expected_date is not null and o.expected_date < current_date
          and r.status in ('siparis_olusturuldu','siparis_verildi','teslimat_bekleniyor')) as is_late,
       (g.id is not null and g.received_qty < g.ordered_qty) as is_short
  from public.purchase_requests r
  join public.products p on p.id = r.product_id
  left join public.suppliers sp on sp.id = r.supplier_id
  left join public.purchase_orders o on o.request_id = r.id
  left join public.goods_receipts g on g.request_id = r.id
  left join public.locations lc on lc.id = g.location_id
  left join public.warehouses lw on lw.id = lc.warehouse_id;

create view public.v_quotes with (security_invoker = true) as
select q.id, q.request_id, q.supplier_id, s.name as supplier_name, q.unit_price, q.delivery_days, q.note, q.is_selected, q.created_at,
       (q.unit_price * r.quantity) as total_price
  from public.supplier_quotes q join public.suppliers s on s.id = q.supplier_id
  join public.purchase_requests r on r.id = q.request_id;

create view public.v_purchase_events with (security_invoker = true) as
select e.request_id, e.seq, e.status, e.at, e.note, public.display_name(e.user_id) as user_name from public.purchase_events e;

-- Bildirimler/uyarilar: gercek stok, transfer ve siparis kayitlarindan uretilir (ayri tablo tutulmaz; bayat veri olmaz)
create view public.v_alerts with (security_invoker = true) as
select 'kritik_stok'::text as kind, (c.sku || ' – ' || c.name) as title,
       ('Toplam ' || trim_scale(c.total_qty) || ' ' || c.base_unit || ' (kritik seviye ≤ ' || trim_scale(c.critical_level) || ')') as detail,
       null::timestamptz as at
  from public.v_critical_stock c
union all
select case when t.is_overdue and public.is_overseer() then 'geciken_transfer' else 'bekleyen_transfer' end,
       ('TR-' || lpad(t.transfer_no::text, 4, '0') || ' · ' || t.sku),
       (trim_scale(t.quantity) || ' ' || t.base_unit || ' · ' || t.from_warehouse_name || ' → ' || t.to_warehouse_name
        || ' · ' || case t.status when 'talep' then 'Talep oluşturuldu' when 'onaylandi' then 'Onaylandı'
                                  when 'hazirlaniyor' then 'Hazırlanıyor' else 'Sevkiyatta' end),
       t.created_at
  from public.v_open_transfers t
union all
select 'geciken_siparis',
       ('SA-' || lpad(v.request_no::text, 4, '0') || ' · ' || v.sku),
       (trim_scale(coalesce(v.order_qty, v.quantity)) || ' ' || v.base_unit || ' · ' || coalesce(v.supplier_name, '—')
        || ' · beklenen teslim ' || to_char(v.expected_date, 'DD.MM.YYYY')),
       v.expected_date::timestamptz
  from public.v_purchase_requests v
 where v.is_late and (public.is_overseer() or public.is_buyer())
union all
select 'onay_bekleyen_talep',
       ('SA-' || lpad(v.request_no::text, 4, '0') || ' · ' || v.sku),
       (trim_scale(v.quantity) || ' ' || v.base_unit || ' · ' || v.priority || ' öncelik · ' || coalesce(v.requester_name, '')),
       v.created_at
  from public.v_purchase_requests v
 where v.status = 'talep' and public.is_overseer();

-- Panel sayaclari (cagiran kullanicinin gorebildigi kayitlar uzerinden)
create view public.v_dashboard_counts with (security_invoker = true) as
select (select count(*) from public.transfers where status in ('talep','onaylandi','hazirlaniyor')) as tr_pending,
       (select count(*) from public.transfers where status = 'sevkiyatta')    as tr_shipping,
       (select count(*) from public.transfers where status = 'teslim_alindi') as tr_done,
       (select count(*) from public.purchase_requests where status in ('talep','onaylandi')) as pr_pending,
       (select count(*) from public.purchase_requests where status in ('siparis_verildi','teslimat_bekleniyor')) as orders_placed,
       (select count(*) from public.purchase_requests where status = 'teslimat_bekleniyor') as orders_waiting,
       (select count(*) from public.v_critical_stock) as critical;

-- ---------- ROW LEVEL SECURITY ----------

alter table public.profiles           enable row level security;
alter table public.warehouses         enable row level security;
alter table public.locations          enable row level security;
alter table public.user_warehouses    enable row level security;
alter table public.products           enable row level security;
alter table public.product_units      enable row level security;
alter table public.stock              enable row level security;
alter table public.transfers          enable row level security;
alter table public.transfer_events    enable row level security;
alter table public.stock_transactions enable row level security;
alter table public.stock_counts       enable row level security;
alter table public.suppliers          enable row level security;
alter table public.purchase_requests  enable row level security;
alter table public.purchase_events    enable row level security;
alter table public.supplier_quotes    enable row level security;
alter table public.purchase_orders    enable row level security;
alter table public.goods_receipts     enable row level security;
alter table public.idem_keys          enable row level security;   -- politika yok: yalnizca RPC (security definer) erisir

-- Okuma
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_overseer());
create policy warehouses_select on public.warehouses for select to authenticated using (public.app_role() is not null);
create policy locations_select  on public.locations  for select to authenticated using (public.app_role() is not null);
create policy uw_select on public.user_warehouses for select to authenticated
  using (user_id = auth.uid() or public.is_overseer());
create policy products_select on public.products for select to authenticated using (public.app_role() is not null);
create policy punits_select   on public.product_units for select to authenticated using (public.app_role() is not null);
create policy stock_select on public.stock for select to authenticated using (public.can_read_location(location_id));
create policy transfers_select on public.transfers for select to authenticated
  using (public.can_use_location(from_location_id) or public.can_use_location(to_location_id));
create policy trev_select on public.transfer_events for select to authenticated
  using (exists (select 1 from public.transfers t where t.id = transfer_id));
create policy tx_select on public.stock_transactions for select to authenticated
  using (public.is_overseer() or user_id = auth.uid());
create policy counts_select on public.stock_counts for select to authenticated using (public.is_overseer());
-- Satin alma: talep/siparis/mal kabul kayitlarini tum aktif roller gorur (mal kabul icin personel de gormeli);
-- tedarikci ve teklif bilgisi yalnizca satin alma personeli, sorumlu ve yoneticiye acik
create policy suppliers_select on public.suppliers for select to authenticated
  using (public.app_role() in ('satin_alma','sorumlu','yonetici'));
create policy quotes_select on public.supplier_quotes for select to authenticated
  using (public.app_role() in ('satin_alma','sorumlu','yonetici'));
create policy pr_select  on public.purchase_requests for select to authenticated using (public.app_role() is not null);
create policy pev_select on public.purchase_events   for select to authenticated using (public.app_role() is not null);
create policy po_select  on public.purchase_orders   for select to authenticated using (public.app_role() is not null);
create policy gr_select  on public.goods_receipts    for select to authenticated using (public.app_role() is not null);

-- Yazma: istemci hicbir tabloya dogrudan yazamaz (urun/depo tanimlari veritabanindan yonetilir; tum islemler yalniz rpc_*).

-- ---------- YETKILER (GRANT) ----------
-- Supabase varsayilan olarak anon/authenticated'a genis yetki verir; once hepsini geri al, sonra gerekeni ver.

revoke all on all tables    in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

grant usage on schema public to authenticated;
grant select on public.profiles, public.warehouses, public.locations, public.user_warehouses, public.products,
                public.product_units, public.stock, public.transfers, public.transfer_events, public.stock_transactions, public.stock_counts,
                public.suppliers, public.purchase_requests, public.purchase_events, public.supplier_quotes, public.purchase_orders,
                public.goods_receipts,
                public.v_stock_overview, public.v_critical_stock, public.v_open_transfers, public.v_history,
                public.v_transfers_all, public.v_transfer_events, public.v_transit_stock, public.v_stock_by_unit,
                public.v_stock_by_warehouse, public.v_daily_movements, public.v_report_by_user, public.v_alerts,
                public.v_purchase_requests, public.v_quotes, public.v_purchase_events, public.v_dashboard_counts
      to authenticated;

grant execute on function public.app_role(), public.is_overseer(), public.is_buyer(), public.can_view_all_stock(),
                          public.display_name(uuid), public.can_use_warehouse(uuid), public.can_use_location(uuid),
                          public.can_read_location(uuid), public.product_stock_all(uuid) to authenticated;
grant execute on function
  public.rpc_stock_in(uuid, uuid, numeric, text, text, text),
  public.rpc_stock_out(uuid, uuid, numeric, text, text, text, text),
  public.rpc_transfer_request(uuid, uuid, uuid, numeric, text, text, text, date, text),
  public.rpc_transfer_approve(uuid),
  public.rpc_transfer_prepare(uuid),
  public.rpc_transfer_ship(uuid),
  public.rpc_transfer_receive(uuid, uuid),
  public.rpc_transfer_cancel(uuid, text),
  public.rpc_count_adjust(uuid, uuid, numeric, text, text),
  public.rpc_user_set_access(uuid, boolean, text, uuid[], text),
  public.rpc_pr_create(uuid, numeric, text, text, text, date, text, text, date, text),
  public.rpc_pr_approve(uuid),
  public.rpc_pr_cancel(uuid, text),
  public.rpc_supplier_save(uuid, text, text, text, text, text, boolean),
  public.rpc_quote_add(uuid, uuid, numeric, integer, text),
  public.rpc_quote_select(uuid),
  public.rpc_order_create(uuid, numeric, numeric, date, date, text),
  public.rpc_order_update(uuid, uuid, numeric, numeric, date, text),
  public.rpc_order_advance(uuid, text),
  public.rpc_goods_receive(uuid, uuid, numeric, numeric, date, text),
  public.rpc_receipt_approve(uuid)
  to authenticated;
