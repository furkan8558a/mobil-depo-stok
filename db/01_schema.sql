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
  role        text        not null default 'personel' check (role in ('personel','sorumlu','yonetici')),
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

create table public.transfers (
  id               uuid primary key default gen_random_uuid(),
  transfer_no      bigint generated always as identity unique,   -- gorunen transfer numarasi (TR-0001)
  product_id       uuid not null references public.products(id),
  from_location_id uuid not null references public.locations(id),
  to_location_id   uuid not null references public.locations(id),
  quantity         numeric(14,3) not null check (quantity > 0),       -- temel birim cinsinden
  status           text not null default 'yolda' check (status in ('yolda','teslim_alindi','iptal')),
  created_by       uuid not null references public.profiles(id),
  created_at       timestamptz not null default now(),
  received_by      uuid references public.profiles(id),
  received_at      timestamptz,
  cancel_reason    text,
  note             text,
  check (from_location_id <> to_location_id)
);

create table public.stock_transactions (
  id              uuid primary key default gen_random_uuid(),
  tx_type         text not null check (tx_type in
                    ('acilis','giris','cikis','transfer_cikis','transfer_giris','transfer_iade','sayim_duzeltme')),
  product_id      uuid not null references public.products(id),
  location_id     uuid not null references public.locations(id),
  delta           numeric(14,3) not null,            -- işaretli değişim (temel birim)
  entered_qty     numeric(14,3),                     -- kullanıcının girdiği miktar
  entered_unit    text,                              -- kullanıcının girdiği birim
  balance_after   numeric(14,3) not null check (balance_after >= 0),
  transfer_id     uuid references public.transfers(id),
  note            text,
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
  select role from public.profiles where id = auth.uid() and is_active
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

-- Gorunen ad: personelin baska personelin ADINI (islemini degil) gorebilmesi icin (ornegin transferi kimin baslattigi)
create function public.display_name(p_user uuid) returns text language sql stable security definer set search_path = public as $$
  select full_name from public.profiles where id = p_user
$$;

create function public.can_use_location(p_loc uuid) returns boolean language sql stable security definer set search_path = public as $$
  select public.can_use_warehouse((select warehouse_id from public.locations where id = p_loc))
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
      case p_role when 'personel' then 'depo personeli' when 'sorumlu' then 'depo sorumlusu' else 'yonetici' end;
  end if;
end $$;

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
                             p_key text, p_transfer uuid, p_hash text default null) returns jsonb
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
                                        balance_after, transfer_id, note, user_id, idempotency_key, request_hash)
    values (p_type, p_product, p_loc, p_delta, p_entered_qty, p_entered_unit, v_new, p_transfer,
            nullif(trim(p_note), ''), auth.uid(), p_key, p_hash)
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
                                     p_key text, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_dup jsonb; v_base numeric; v_h text;
begin
  perform public._require_role('personel');
  perform public._require_warehouse_access(p_location);
  v_h := md5(concat_ws('|', 'out', p_product, p_location, p_qty, p_unit));
  v_dup := public._idem_begin(p_key, v_h);  if v_dup is not null then return v_dup; end if;
  v_base := public._to_base(p_product, p_qty, p_unit);
  return public._move('cikis', p_product, p_location, -v_base, p_qty, p_unit, p_note, p_key, null, v_h);
end $$;

-- Transfer 2 asamalidir: baslatinca kaynak raftan dusulur (yolda), hedef teslim alinca hedefe eklenir.
create function public.rpc_transfer_start(p_product uuid, p_from uuid, p_to uuid, p_qty numeric, p_unit text,
                                          p_key text, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_dup jsonb; v_base numeric; v_tid uuid; v_res jsonb; v_to_active boolean; v_h text;
begin
  perform public._require_role('personel');
  perform public._require_warehouse_access(p_from);
  if p_from = p_to then raise exception 'E_SAME_LOCATION: Kaynak ve hedef konum ayni olamaz.'; end if;
  select (l.is_active and w.is_active) into v_to_active
    from public.locations l join public.warehouses w on w.id = l.warehouse_id where l.id = p_to;
  if v_to_active is null then raise exception 'E_LOCATION_NOT_FOUND: Hedef raf/konum bulunamadi.'; end if;
  if not v_to_active then raise exception 'E_LOCATION_INACTIVE: Hedef raf veya depo pasif durumda.'; end if;
  v_h := md5(concat_ws('|', 'transfer', p_product, p_from, p_to, p_qty, p_unit));
  v_dup := public._idem_begin(p_key, v_h);  if v_dup is not null then return v_dup; end if;
  v_base := public._to_base(p_product, p_qty, p_unit);
  insert into public.transfers(product_id, from_location_id, to_location_id, quantity, created_by, note)
    values (p_product, p_from, p_to, v_base, auth.uid(), nullif(trim(p_note), '')) returning id into v_tid;
  v_res := public._move('transfer_cikis', p_product, p_from, -v_base, p_qty, p_unit, p_note, p_key, v_tid, v_h);
  return v_res || jsonb_build_object('transfer_id', v_tid);
end $$;

create function public.rpc_transfer_receive(p_transfer_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.transfers%rowtype; v_wh uuid; v_res jsonb;
begin
  perform public._require_role('personel');
  select * into t from public.transfers where id = p_transfer_id for update;
  if not found then raise exception 'E_TRANSFER_NOT_FOUND: Transfer kaydi bulunamadi.'; end if;
  select warehouse_id into v_wh from public.locations where id = t.to_location_id;
  if not public.can_use_warehouse(v_wh) then
    raise exception 'E_FORBIDDEN_WAREHOUSE: Bu transferi teslim alma yetkiniz yok (hedef depo yetkisi gerekir).';
  end if;
  if t.status = 'teslim_alindi' then   -- cift tiklama / tekrar gonderim: tekrar stok eklenmez
    return jsonb_build_object('ok', true, 'duplicate', true, 'transfer_id', t.id);
  end if;
  if t.status = 'iptal' then raise exception 'E_TRANSFER_CLOSED: Bu transfer iptal edilmis.'; end if;
  update public.transfers set status = 'teslim_alindi', received_by = auth.uid(), received_at = now() where id = t.id;
  v_res := public._move('transfer_giris', t.product_id, t.to_location_id, t.quantity, null, null, null, null, t.id);
  return v_res || jsonb_build_object('transfer_id', t.id);
end $$;

create function public.rpc_transfer_cancel(p_transfer_id uuid, p_reason text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare t public.transfers%rowtype; v_res jsonb;
begin
  if public._require_user() <> 'sorumlu' then
    raise exception 'E_FORBIDDEN_ROLE: Transfer iptali yalnizca depo sorumlusu tarafindan yapilabilir.';
  end if;
  if p_reason is null or length(trim(p_reason)) < 3 then
    raise exception 'E_REASON_REQUIRED: Iptal gerekcesi zorunludur.';
  end if;
  select * into t from public.transfers where id = p_transfer_id for update;
  if not found then raise exception 'E_TRANSFER_NOT_FOUND: Transfer kaydi bulunamadi.'; end if;
  if t.status <> 'yolda' then raise exception 'E_TRANSFER_CLOSED: Yalnizca "yolda" transferler iptal edilebilir.'; end if;
  update public.transfers set status = 'iptal', cancel_reason = trim(p_reason), received_by = auth.uid(), received_at = now()
   where id = t.id;
  v_res := public._move('transfer_iade', t.product_id, t.from_location_id, t.quantity, null, null,
                        'Transfer iptali: ' || trim(p_reason), null, t.id);
  return v_res || jsonb_build_object('transfer_id', t.id);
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
create function public.rpc_user_set_access(p_user uuid, p_active boolean, p_role text, p_warehouses uuid[]) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform public._require_role('yonetici');
  if p_user = auth.uid() then
    raise exception 'E_SELF_LOCKOUT: Kendi hesabinizin rolunu veya durumunu degistiremezsiniz.';
  end if;
  if p_role is null or p_role not in ('personel','sorumlu','yonetici') then
    raise exception 'E_BAD_ROLE: Gecersiz rol.';
  end if;
  if not exists (select 1 from public.profiles where id = p_user) then
    raise exception 'E_USER_NOT_FOUND: Kullanici bulunamadi.';
  end if;
  if exists (select 1 from unnest(coalesce(p_warehouses, '{}'::uuid[])) w where not exists (select 1 from public.warehouses x where x.id = w)) then
    raise exception 'E_LOCATION_NOT_FOUND: Depo bulunamadi.';
  end if;
  update public.profiles set is_active = coalesce(p_active, false), role = p_role where id = p_user;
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

-- Kritik stok uyarisi yalnizca sorumlu ve yoneticiye doner
create view public.v_critical_stock with (security_invoker = true) as
select p.id as product_id, p.sku, p.name, p.base_unit, p.critical_level,
       coalesce(sum(s.quantity), 0) as total_qty
  from public.products p
  left join public.stock s on s.product_id = p.id
 where p.is_active and public.is_overseer()
 group by p.id
having coalesce(sum(s.quantity), 0) <= p.critical_level;

create view public.v_open_transfers with (security_invoker = true) as
select t.id, t.transfer_no, t.status, t.quantity, t.created_at, t.note,
       p.sku, p.name as product_name, p.base_unit,
       lf.code as from_code, wf.code as from_warehouse, wf.name as from_warehouse_name,
       lt.code as to_code, wt.code as to_warehouse, wt.name as to_warehouse_name,
       (now() - t.created_at) > interval '24 hours' as is_overdue,
       t.created_by, public.display_name(t.created_by) as started_by
  from public.transfers t
  join public.products p on p.id = t.product_id
  join public.locations lf on lf.id = t.from_location_id join public.warehouses wf on wf.id = lf.warehouse_id
  join public.locations lt on lt.id = t.to_location_id   join public.warehouses wt on wt.id = lt.warehouse_id
 where t.status = 'yolda';

create view public.v_transfers_all with (security_invoker = true) as
select t.id, t.transfer_no, t.status, t.quantity, t.created_at, t.received_at, t.cancel_reason,
       p.sku, p.name as product_name, p.base_unit,
       wf.id as from_warehouse_id, wt.id as to_warehouse_id,
       wf.name as from_warehouse_name, lf.code as from_code, wt.name as to_warehouse_name, lt.code as to_code,
       public.display_name(t.created_by) as started_by, public.display_name(t.received_by) as received_by_name,
       (t.status = 'yolda' and now() - t.created_at > interval '24 hours') as is_overdue
  from public.transfers t
  join public.products p on p.id = t.product_id
  join public.locations lf on lf.id = t.from_location_id join public.warehouses wf on wf.id = lf.warehouse_id
  join public.locations lt on lt.id = t.to_location_id   join public.warehouses wt on wt.id = lt.warehouse_id;

create view public.v_history with (security_invoker = true) as
select x.id, x.created_at, x.tx_type, x.delta, x.entered_qty, x.entered_unit, x.balance_after, x.note,
       p.sku, p.name as product_name, p.base_unit, l.code as location_code, w.code as warehouse_code, w.name as warehouse_name,
       x.user_id, pr.full_name as user_name
  from public.stock_transactions x
  join public.products p on p.id = x.product_id
  join public.locations l on l.id = x.location_id
  join public.warehouses w on w.id = l.warehouse_id
  left join public.profiles pr on pr.id = x.user_id;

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

-- Bildirimler/uyarilar: gercek stok ve transfer kayitlarindan uretilir (ayri tablo tutulmaz; bayat veri olmaz)
create view public.v_alerts with (security_invoker = true) as
select 'kritik_stok'::text as kind, (c.sku || ' – ' || c.name) as title,
       ('Toplam ' || trim_scale(c.total_qty) || ' ' || c.base_unit || ' (kritik seviye ≤ ' || trim_scale(c.critical_level) || ')') as detail,
       null::timestamptz as at
  from public.v_critical_stock c
union all
select case when t.is_overdue and public.is_overseer() then 'geciken_transfer' else 'bekleyen_transfer' end,
       ('TR-' || lpad(t.transfer_no::text, 4, '0') || ' · ' || t.sku),
       (trim_scale(t.quantity) || ' ' || t.base_unit || ' · ' || t.from_warehouse_name || ' → ' || t.to_warehouse_name),
       t.created_at
  from public.v_open_transfers t;

-- ---------- ROW LEVEL SECURITY ----------

alter table public.profiles           enable row level security;
alter table public.warehouses         enable row level security;
alter table public.locations          enable row level security;
alter table public.user_warehouses    enable row level security;
alter table public.products           enable row level security;
alter table public.product_units      enable row level security;
alter table public.stock              enable row level security;
alter table public.transfers          enable row level security;
alter table public.stock_transactions enable row level security;
alter table public.stock_counts       enable row level security;

-- Okuma
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid() or public.is_overseer());
create policy warehouses_select on public.warehouses for select to authenticated using (public.app_role() is not null);
create policy locations_select  on public.locations  for select to authenticated using (public.app_role() is not null);
create policy uw_select on public.user_warehouses for select to authenticated
  using (user_id = auth.uid() or public.is_overseer());
create policy products_select on public.products for select to authenticated using (public.app_role() is not null);
create policy punits_select   on public.product_units for select to authenticated using (public.app_role() is not null);
create policy stock_select on public.stock for select to authenticated using (public.can_use_location(location_id));
create policy transfers_select on public.transfers for select to authenticated
  using (public.can_use_location(from_location_id) or public.can_use_location(to_location_id));
create policy tx_select on public.stock_transactions for select to authenticated
  using (public.is_overseer() or user_id = auth.uid());
create policy counts_select on public.stock_counts for select to authenticated using (public.is_overseer());

-- Yazma: istemci hicbir tabloya dogrudan yazamaz (urun/depo tanimlari veritabanindan yonetilir; stok islemleri yalniz rpc_*).

-- ---------- YETKILER (GRANT) ----------
-- Supabase varsayilan olarak anon/authenticated'a genis yetki verir; once hepsini geri al, sonra gerekeni ver.

revoke all on all tables    in schema public from anon, authenticated;
revoke all on all functions in schema public from public, anon, authenticated;

grant usage on schema public to authenticated;
grant select on public.profiles, public.warehouses, public.locations, public.user_warehouses, public.products,
                public.product_units, public.stock, public.transfers, public.stock_transactions, public.stock_counts,
                public.v_stock_overview, public.v_critical_stock, public.v_open_transfers, public.v_history,
                public.v_transfers_all, public.v_stock_by_unit, public.v_stock_by_warehouse, public.v_daily_movements, public.v_report_by_user, public.v_alerts
      to authenticated;

grant execute on function public.app_role(), public.is_overseer(), public.display_name(uuid), public.can_use_warehouse(uuid), public.can_use_location(uuid) to authenticated;
grant execute on function
  public.rpc_stock_in(uuid, uuid, numeric, text, text, text),
  public.rpc_stock_out(uuid, uuid, numeric, text, text, text),
  public.rpc_transfer_start(uuid, uuid, uuid, numeric, text, text, text),
  public.rpc_transfer_receive(uuid),
  public.rpc_transfer_cancel(uuid, text),
  public.rpc_count_adjust(uuid, uuid, numeric, text, text),
  public.rpc_user_set_access(uuid, boolean, text, uuid[])
  to authenticated;
