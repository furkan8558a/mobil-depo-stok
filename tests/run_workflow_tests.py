#!/usr/bin/env python3
"""
Is akisi (transfer 5 asama, satin alma 8 asama, 4 rol) test paketi (gercek PostgreSQL 16, Supabase auth.uid()/rol modeli taklit edilir).
Her RPC cagrisi 'authenticated' rolu + JWT 'sub' ayari ile, ayri bir islem (transaction) icinde yapilir;
yani tarayicidan supabase-js ile yapilan cagriyla ayni yetki modeli test edilir.

Cikti: tests/results.json ve tests/results.md  (beklenen / gerceklesen sonuc tablosu)
"""
import json, os, re, sys, threading, time, uuid, collections
import psycopg2, subprocess
subprocess.run([os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "db", "reset_local.sh")], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)   # temiz veritabani

DSN = dict(host="localhost", dbname="depo", user="postgres", password="localtest")
RESULTS = []


def connect():
    return psycopg2.connect(**DSN)


ADMIN = connect(); ADMIN.autocommit = True


def q(sql, args=None):
    with ADMIN.cursor() as c:
        c.execute(sql, args); 
        return c.fetchall() if c.description else None


def one(sql, args=None):
    r = q(sql, args); return r[0][0] if r else None


def err_code(e):
    m = re.search(r"(E_[A-Z_]+)", str(e)); return m.group(1) if m else "SQL:" + (e.pgcode or "?")


def call(uid, fn, *args, conn=None):
    """('ok', jsonb) ya da ('err', 'E_KOD')"""
    own = conn is None
    conn = conn or connect()
    try:
        cur = conn.cursor()
        cur.execute("set local role authenticated")
        cur.execute("select set_config('request.jwt.claim.sub', %s, true)", (str(uid) if uid else "",))
        ph = ",".join(["%s::uuid[]" if isinstance(x, list) else "%s" for x in args])
        cur.execute(f"select public.{fn}({ph})", args)
        res = cur.fetchone()[0]; conn.commit()
        return ("ok", res)
    except psycopg2.Error as e:
        conn.rollback(); return ("err", err_code(e))
    finally:
        if own: conn.close()


def as_user(uid, sql, args=None, role="authenticated"):
    """Rol + kimlik ile ham SQL (RLS testleri). ('ok', rows|rowcount) ya da ('err', mesaj)"""
    conn = connect()
    try:
        cur = conn.cursor(); cur.execute(f"set local role {role}")
        cur.execute("select set_config('request.jwt.claim.sub', %s, true)", (str(uid) if uid else "",))
        cur.execute(sql, args)
        out = cur.fetchall() if cur.description else cur.rowcount
        conn.commit(); return ("ok", out)
    except psycopg2.Error as e:
        conn.rollback(); return ("err", (e.pgerror or str(e)).splitlines()[0])
    finally:
        conn.close()


def record(tc, scenario, name, expected, actual, passed):
    RESULTS.append(dict(id=tc, scenario=scenario, name=name, expected=expected, actual=actual, passed=bool(passed)))
    print(("PASS " if passed else "FAIL ") + tc + " " + name + "  ->  " + str(actual))


# ---------- Kurulum ----------
def mk_user(email, name):
    uid = uuid.uuid4()
    q("insert into auth.users(id,email,raw_user_meta_data) values (%s,%s,%s)",
      (str(uid), email, json.dumps({"full_name": name, "role": "sorumlu"})))   # istemci 'role' gonderse bile yok sayilmali
    return uid


SOR = mk_user("sorumlu@t.test", "Sorumlu")
P_ANA = mk_user("p_ana@t.test", "Personel ANA")
P_BOA = mk_user("p_boa@t.test", "Personel BOA")
SATIN = mk_user("satin@t.test", "Satin Alma")
YON = mk_user("yonetici@t.test", "Yonetici")
q("update public.profiles set is_active=true where id in (%s,%s,%s,%s,%s)", tuple(str(x) for x in (SOR, P_ANA, P_BOA, SATIN, YON)))
q("update public.profiles set role='sorumlu' where id=%s", (str(SOR),))
q("update public.profiles set role='satin_alma', department='Satin Alma' where id=%s", (str(SATIN),))
q("update public.profiles set role='yonetici' where id=%s", (str(YON),))
ana = one("select id from warehouses where code='ANA'"); boa = one("select id from warehouses where code='BOA'")
for u, w in [(P_ANA, ana), (P_BOA, boa)]:
    q("insert into user_warehouses values (%s,%s)", (str(u), str(w)))

PID = {s: i for s, i in q("select sku,id from products")}
LOC = {c: i for c, i in q("select code,id from locations")}


def stock(sku, loc): return float(one("select coalesce((select quantity from stock where product_id=%s and location_id=%s),0)",
                                         (str(PID[sku]), str(LOC[loc]))))
def ntx(**kw):
    return one("select count(*) from stock_transactions where tx_type<>'acilis'")
def key(): return "k-" + uuid.uuid4().hex[:12]
def tr_req(u, sku, frm, to, qty, unit="adet", reason="bakim_ihtiyaci", note=None):
    st, r = call(u, "rpc_transfer_request", PID[sku], LOC[frm], LOC[to], qty, unit, reason, note, None, key())
    return (r["transfer_id"] if st == "ok" else None), (st, r)
def tr_status(tid): return one("select status from transfers where id=%s", (tid,))
def tr_to_ship(src_user, tid):
    """onay (sorumlu) -> hazirlama -> sevkiyat (kaynak depo personeli)"""
    a = call(SOR, "rpc_transfer_approve", tid); b = call(src_user, "rpc_transfer_prepare", tid); c = call(src_user, "rpc_transfer_ship", tid)
    return a, b, c


import datetime
def key(): return "k-" + uuid.uuid4().hex[:12]
def st_of(table, id_): return one(f"select status from {table} where id=%s", (str(id_),))
def tr_req(u, sku, frm, to, qty, unit="adet", reason="bakim_ihtiyaci", note=None, k=None):
    st, r = call(u, "rpc_transfer_request", PID[sku], LOC[frm], LOC[to], qty, unit, reason, note, None, k or key())
    return (r["transfer_id"] if st == "ok" else None), (st, r)
def e(x): return x[1] if x[0] == "err" else "ok"
def sq(sku, loc): return stock(sku, loc)

# ========= TRANSFER =========
# W-01 talep stok degistirmez; yetersiz stoklu talep reddedilir; gecersiz neden reddedilir
b = (sq("RLM-6204", "A-01-02"), sq("RLM-6204", "B-01-01"))
tid, rq = tr_req(P_BOA, "RLM-6204", "A-01-02", "B-01-01", 5, note="Bakim ekibi 5 adet rulman istiyor")   # hedef depo personeli talep acar
tooMuch = tr_req(P_BOA, "RLM-6204", "A-01-02", "B-01-01", 999999 if False else sq("RLM-6204", "A-01-02") + 1)[1]
badReason = call(P_BOA, "rpc_transfer_request", PID["RLM-6204"], LOC["A-01-02"], LOC["B-01-01"], 1, "adet", "kotu_neden", None, None, key())
record("W-01", "Transfer", "Talep olusturma: stok degismez; yetersiz stok ve gecersiz neden reddedilir",
       "talep ok, stok sabit; E_INSUFFICIENT_STOCK; E_BAD_REASON",
       f"{rq[0]}, stok sabit={(sq('RLM-6204','A-01-02'), sq('RLM-6204','B-01-01')) == b}; {e(tooMuch)}; {e(badReason)}",
       rq[0] == "ok" and (sq("RLM-6204", "A-01-02"), sq("RLM-6204", "B-01-01")) == b and tooMuch == ("err", "E_INSUFFICIENT_STOCK") and badReason == ("err", "E_BAD_REASON")
       and st_of("transfers", tid) == "talep")

# W-02 asama sirasi zorunlu
x1 = call(P_ANA, "rpc_transfer_prepare", tid)       # onaysiz hazirlama
x2 = call(P_ANA, "rpc_transfer_ship", tid)          # hazirlamadan sevkiyat
x3 = call(P_BOA, "rpc_transfer_receive", tid)       # sevkiyatsiz teslim
record("W-02", "Transfer", "Asama sirasi atlanamaz: onaysiz hazirlama, hazirliksiz sevkiyat, sevkiyatsiz teslim reddedilir",
       "3 x E_BAD_STATE; durum 'talep'", f"{e(x1)}; {e(x2)}; {e(x3)}; durum={st_of('transfers', tid)}",
       x1 == ("err", "E_BAD_STATE") and x2 == ("err", "E_BAD_STATE") and x3 == ("err", "E_BAD_STATE") and st_of("transfers", tid) == "talep")

# W-03 rol matrisi (transfer)
y1 = call(P_ANA, "rpc_transfer_approve", tid)       # personel onaylayamaz
y2 = call(YON, "rpc_transfer_approve", tid)         # yonetici onaylayamaz
y3 = call(SATIN, "rpc_transfer_approve", tid)       # satin alma onaylayamaz
y4 = tr_req(SATIN, "RLM-6204", "A-01-02", "B-01-01", 1)[1]   # satin alma talep acamaz
y5 = tr_req(YON, "RLM-6204", "A-01-02", "B-01-01", 1)[1]     # yonetici talep acamaz
record("W-03", "Rol", "Transfer onayi yalniz sorumlu; satin alma personeli ve yonetici transfer talebi de acamaz",
       "5 x E_FORBIDDEN_ROLE", " ; ".join(e(x) for x in (y1, y2, y3, y4, y5)),
       all(x == ("err", "E_FORBIDDEN_ROLE") for x in (y1, y2, y3, y4, y5)) and st_of("transfers", tid) == "talep")

# W-04 tam akis + cift tiklama + stok adimlari
src0, dst0 = sq("RLM-6204", "A-01-02"), sq("RLM-6204", "B-01-01")
a1 = call(SOR, "rpc_transfer_approve", tid); a2 = call(SOR, "rpc_transfer_approve", tid)
p1 = call(P_BOA, "rpc_transfer_prepare", tid)            # hedef depo personeli hazirlayamaz (kaynak depo isi)
p2 = call(P_ANA, "rpc_transfer_prepare", tid)
s_prev = (sq("RLM-6204", "A-01-02"), sq("RLM-6204", "B-01-01"))
sh1 = call(P_ANA, "rpc_transfer_ship", tid); sh2 = call(P_ANA, "rpc_transfer_ship", tid)
s_ship = (sq("RLM-6204", "A-01-02"), sq("RLM-6204", "B-01-01"))
transit = float(one("select coalesce(sum(qty),0) from v_transit_stock where sku='RLM-6204'") or 0)
r1 = call(P_ANA, "rpc_transfer_receive", tid)            # kaynak depo personeli teslim alamaz
r2 = call(P_BOA, "rpc_transfer_receive", tid); r3 = call(P_BOA, "rpc_transfer_receive", tid)
s_end = (sq("RLM-6204", "A-01-02"), sq("RLM-6204", "B-01-01"))
transit2 = float(one("select coalesce(sum(qty),0) from v_transit_stock where sku='RLM-6204'") or 0)
record("W-04", "Transfer", "Ornek akis (5 adet): Ana -5, Bakim-Onarim +5, transferdeki stok 5->0; cift tiklama stogu iki kez islemez",
       "onay/hazirlik stok sabit; sevkiyatta kaynak -5 ve transferdeki=5; teslimde hedef +5, transferdeki=0; cift tiklamalar duplicate",
       f"sabit={s_prev == (src0, dst0)}; sevkiyat={s_ship}, transfer={transit:.0f}; son={s_end}, transfer={transit2:.0f}; dup={a2[1].get('duplicate')},{sh2[1].get('duplicate')},{r3[1].get('duplicate')}; {e(p1)}; {e(r1)}",
       s_prev == (src0, dst0) and s_ship == (src0 - 5, dst0) and transit == 5 and s_end == (src0 - 5, dst0 + 5) and transit2 == 0
       and a2[1]["duplicate"] and sh2[1]["duplicate"] and r3[1]["duplicate"] and p1 == ("err", "E_FORBIDDEN_WAREHOUSE") and r1 == ("err", "E_FORBIDDEN_WAREHOUSE")
       and st_of("transfers", tid) == "teslim_alindi")

# W-05 asama gecmisi (ilerleme gostergesi verisi)
ev = q("select status, user_id from transfer_events where transfer_id=%s order by seq", (str(tid),))
who = {str(BOA_): "boa" for BOA_ in [P_BOA]}
expected = [("talep", str(P_BOA)), ("onaylandi", str(SOR)), ("hazirlaniyor", str(P_ANA)), ("sevkiyatta", str(P_ANA)), ("teslim_alindi", str(P_BOA))]
record("W-05", "Transfer", "Her asama icin tarih ve islemi yapan kullanici kaydedilir (5 olay, dogru kisi, dogru sira)",
       "talep->onaylandi->hazirlaniyor->sevkiyatta->teslim_alindi ve yapan kullanicilar", [x[0] for x in ev],
       [(a, str(b)) for a, b in ev] == expected)

# W-06 talep idempotency
k = key(); n0 = one("select count(*) from transfers")
i1 = call(P_BOA, "rpc_transfer_request", PID["CIV-M10"], LOC["A-01-01"], LOC["B-01-01"], 10, "adet", "stok_dengeleme", None, None, k)
i2 = call(P_BOA, "rpc_transfer_request", PID["CIV-M10"], LOC["A-01-01"], LOC["B-01-01"], 10, "adet", "stok_dengeleme", None, None, k)
i3 = call(P_BOA, "rpc_transfer_request", PID["CIV-M10"], LOC["A-01-01"], LOC["B-01-01"], 20, "adet", "stok_dengeleme", None, None, k)
record("W-06", "Transfer", "Ayni anahtarla tekrar gonderilen talep ikinci kayit uretmez; ayni anahtar farkli icerikle reddedilir",
       "1 yeni kayit, duplicate=true; E_KEY_REUSED", f"yeni={one('select count(*) from transfers')-n0}; dup={i2[1].get('duplicate')}; {e(i3)}",
       one("select count(*) from transfers") - n0 == 1 and i2[1]["duplicate"] is True and i3 == ("err", "E_KEY_REUSED") and i1[1]["transfer_id"] == i2[1]["transfer_id"])
tidk = i1[1]["transfer_id"]

# W-07 sevkiyat aninda stok yetersizse islem geri alinir (atomik)
call(SOR, "rpc_transfer_approve", tidk); call(P_ANA, "rpc_transfer_prepare", tidk)
call(SOR, "rpc_count_adjust", PID["CIV-M10"], LOC["A-01-01"], 5, "Test: sevkiyat oncesi sayim farki", key())   # stok 5'e iner
sh = call(P_ANA, "rpc_transfer_ship", tidk)
record("W-07", "Transfer", "Hazirlik sonrasi stok azalirsa sevkiyat reddedilir; durum 'hazirlaniyor' kalir, stok degismez",
       "E_INSUFFICIENT_STOCK; durum hazirlaniyor", f"{e(sh)}; durum={st_of('transfers', tidk)}; stok={sq('CIV-M10','A-01-01'):.0f}",
       sh == ("err", "E_INSUFFICIENT_STOCK") and st_of("transfers", tidk) == "hazirlaniyor" and sq("CIV-M10", "A-01-01") == 5)

# W-08 iptal: hazirlik asamasinda stok degismez; kapali transfer tekrar islenemez
before = sq("CIV-M10", "A-01-01")
c1 = call(SOR, "rpc_transfer_cancel", tidk, "Stok yetersiz, talep iptal"); c2 = call(SOR, "rpc_transfer_cancel", tidk, "tekrar iptal")
c3 = call(P_ANA, "rpc_transfer_prepare", tidk)
record("W-08", "Transfer", "Sevkiyat oncesi iptalde stok degismez; iptal edilen transfer tekrar iptal/ilerletilemez",
       "ok, stok sabit; E_TRANSFER_CLOSED x2", f"{c1[0]}, stok={sq('CIV-M10','A-01-01'):.0f}; {e(c2)}; {e(c3)}",
       c1[0] == "ok" and sq("CIV-M10", "A-01-01") == before and c2 == ("err", "E_TRANSFER_CLOSED") and c3 == ("err", "E_TRANSFER_CLOSED"))

# W-09 gorunurluk: personel yalniz kendi depolarini iceren transferleri gorur
n_ana = as_user(P_ANA, "select count(*) from transfers")[1][0][0]
unrelated = P_BOA
total = one("select count(*) from transfers")
record("W-09", "Rol", "Transfer kayitlari RLS ile sinirlidir; satin alma personeli transferleri goremez",
       "personel > 0 ve <= toplam; satin alma = 0", f"personel={n_ana}/{total}; satin_alma={as_user(SATIN, 'select count(*) from transfers')[1][0][0]}",
       0 < n_ana <= total and as_user(SATIN, "select count(*) from transfers")[1][0][0] == 0)

# ========= SATIN ALMA =========
SUP = {n: i for n, i in q("select name, id from suppliers")}
S1 = SUP["Anadolu Rulman A.Ş."]; S2 = SUP["Delta Endüstriyel Yağ"]
def pr_new(u, sku="RLM-6205", qty=100, unit="adet", reason="Stok yetersiz", prio="yuksek", k=None):
    st, r = call(u, "rpc_pr_create", PID[sku], qty, unit, reason, prio, None, None, "Rulman ihtiyaci", None, k or key())
    return (r["request_id"] if st == "ok" else None), (st, r)

# P-01 talep + dogrulamalar + bagimsizlik
trn0 = one("select count(*) from transfers")
rid, rr = pr_new(P_ANA)
v1 = call(P_ANA, "rpc_pr_create", PID["RLM-6205"], 5, "adet", "ab", "normal", None, None, None, None, key())      # kisa neden
v2 = call(P_ANA, "rpc_pr_create", PID["RLM-6205"], 5, "adet", "Stok yetersiz", "cok_acil", None, None, None, None, key())
v3 = call(P_ANA, "rpc_pr_create", PID["RLM-6205"], 5, "adet", "Stok yetersiz", "normal", datetime.date(2020, 1, 1), None, None, datetime.date(2026, 1, 1), key())
v4 = call(P_ANA, "rpc_pr_create", PID["RLM-6205"], 0, "adet", "Stok yetersiz", "normal", None, None, None, None, key())
v5 = call(SATIN, "rpc_pr_create", PID["RLM-6205"], 5, "adet", "Stok yetersiz", "normal", None, None, None, None, key())
record("P-01", "Satin alma", "Talep: personel acar (durum 'talep'); kisa neden, gecersiz oncelik, gecmis tarih, sifir miktar ve satin alma personeli reddedilir",
       "ok; E_REASON_REQUIRED; E_BAD_PRIORITY; E_BAD_DATE; E_BAD_QTY; E_FORBIDDEN_ROLE", f"{rr[0]}; {e(v1)}; {e(v2)}; {e(v3)}; {e(v4)}; {e(v5)}",
       rr[0] == "ok" and st_of("purchase_requests", rid) == "talep" and v1 == ("err", "E_REASON_REQUIRED") and v2 == ("err", "E_BAD_PRIORITY")
       and v3 == ("err", "E_BAD_DATE") and v4 == ("err", "E_BAD_QTY") and v5 == ("err", "E_FORBIDDEN_ROLE") and one("select count(*) from transfers") == trn0)

# P-02 rol matrisi (satin alma islemleri)
stk = sq("RLM-6205", "A-01-02")
z = {
 "personel onay": call(P_ANA, "rpc_pr_approve", rid), "satin onay": call(SATIN, "rpc_pr_approve", rid), "yonetici onay": call(YON, "rpc_pr_approve", rid),
 "personel tedarikci": call(P_ANA, "rpc_supplier_save", None, "Hack Ltd", None, None, None, None, True),
 "sorumlu tedarikci": call(SOR, "rpc_supplier_save", None, "Hack Ltd", None, None, None, None, True),
 "yonetici tedarikci": call(YON, "rpc_supplier_save", None, "Hack Ltd", None, None, None, None, True),
 "sorumlu teklif": call(SOR, "rpc_quote_add", rid, S1, 10, 5, None),
 "satin stok girisi": call(SATIN, "rpc_stock_in", PID["RLM-6205"], LOC["A-01-02"], 1, "adet", key(), None),
 "satin stok cikisi": call(SATIN, "rpc_stock_out", PID["RLM-6205"], LOC["A-01-02"], 1, "adet", key(), None, "tuketim"),
 "satin sayim": call(SATIN, "rpc_count_adjust", PID["RLM-6205"], LOC["A-01-02"], 1, "x yy", key()),
 "satin mal kabul": call(SATIN, "rpc_goods_receive", rid, LOC["A-01-02"], 1, 0, None, None),
}
record("P-02", "Rol", "Yetkisiz roller satin alma/stok islemlerini yapamaz (yalniz rolun kendi islemleri calisir)",
       "11 x E_FORBIDDEN_ROLE; stok degismez", {k: e(v) for k, v in z.items()},
       all(v == ("err", "E_FORBIDDEN_ROLE") for v in z.values()) and sq("RLM-6205", "A-01-02") == stk)

# P-03 siparis akisi: sira zorunlu
w1 = call(SATIN, "rpc_quote_add", rid, S1, 12.5, 5, "Ilk teklif")                       # onaysiz talebe teklif
a_ = call(SOR, "rpc_pr_approve", rid)
w2 = call(SATIN, "rpc_order_create", rid, 100, 12.5, datetime.date.today() + datetime.timedelta(days=5), None, None)      # tedarikci secmeden siparis
q1 = call(SATIN, "rpc_quote_add", rid, S1, 12.5, 5, "Ilk teklif"); q2 = call(SATIN, "rpc_quote_add", rid, S2, 11.0, 9, "Daha ucuz, daha gec")
cmp_ = q("select supplier_name, unit_price, delivery_days from v_quotes where request_id=%s order by unit_price", (str(rid),))
sel = call(SATIN, "rpc_quote_select", q2[1]["quote_id"])
record("P-03", "Satin alma", "Onaysiz talebe teklif ve tedarikcisiz siparis reddedilir; teklifler karsilastirilir; tedarikci secilince asama ilerler",
       "E_BAD_STATE x2; 2 teklif; secim ok -> tedarikci_secildi", f"{e(w1)}; {e(w2)}; teklifler={cmp_}; durum={st_of('purchase_requests', rid)}",
       w1 == ("err", "E_BAD_STATE") and w2 == ("err", "E_BAD_STATE") and len(cmp_) == 2 and sel[0] == "ok" and st_of("purchase_requests", rid) == "tedarikci_secildi"
       and one("select supplier_id from purchase_requests where id=%s", (str(rid),)) == S2)

# P-04 siparis olustur/duzenle/ilerlet
exp = datetime.date.today() + datetime.timedelta(days=9)
o1 = call(SATIN, "rpc_order_create", rid, 100, 11.0, exp, None, "Delta ile gorusuldu"); o1b = call(SATIN, "rpc_order_create", rid, 100, 11.0, exp, None, None)
bad_date = call(SATIN, "rpc_order_update", rid, None, 100, 11.0, datetime.date(2000, 1, 1), None)
up = call(SATIN, "rpc_order_update", rid, S1, 120, 12.0, exp + datetime.timedelta(days=2), "Tedarikci degisti, miktar artti")
skip = call(SATIN, "rpc_order_advance", rid, "teslimat_bekleniyor")           # 'verildi' asamasini atlayamaz
adv1 = call(SATIN, "rpc_order_advance", rid, "siparis_verildi"); adv1b = call(SATIN, "rpc_order_advance", rid, "siparis_verildi")
adv2 = call(SATIN, "rpc_order_advance", rid, "teslimat_bekleniyor")
od = q("select quantity, unit_price, supplier_id from purchase_orders where request_id=%s", (str(rid),))[0]
stk_now = sq("RLM-6205", "A-01-02")
record("P-04", "Satin alma", "Siparis olusturma, duzenleme (tedarikci/miktar/fiyat), sirali durum ilerletme; siparis vermek stogu ARTIRMAZ",
       "siparis ok, tekrar duplicate; gecmis tarih E_BAD_DATE; guncelleme ok; asama atlama E_BAD_STATE; durum teslimat_bekleniyor; stok sabit",
       f"{o1[0]}/{o1b[1].get('duplicate')}; {e(bad_date)}; {up[0]}; {e(skip)}; {adv1[0]}/{adv1b[1].get('duplicate')}/{adv2[0]}; durum={st_of('purchase_requests', rid)}; siparis={od}; stok={stk_now:.0f}",
       o1[0] == "ok" and o1b[1]["duplicate"] and bad_date == ("err", "E_BAD_DATE") and up[0] == "ok" and skip == ("err", "E_BAD_STATE")
       and adv1[0] == "ok" and adv1b[1]["duplicate"] and adv2[0] == "ok" and st_of("purchase_requests", rid) == "teslimat_bekleniyor"
       and float(od[0]) == 120 and float(od[1]) == 12.0 and od[2] == S1 and stk_now == stk)

# P-05 mal kabul: stok yalniz burada artar
m1 = call(P_ANA, "rpc_goods_receive", rid, LOC["B-01-01"], 120, 0, None, None)           # yetkisiz depo
m2 = call(P_ANA, "rpc_goods_receive", rid, LOC["A-01-02"], 100, 150, None, None)         # hasarli > teslim
m3 = call(P_ANA, "rpc_goods_receive", rid, LOC["A-01-02"], 0, 0, None, None)
m4 = call(P_ANA, "rpc_goods_receive", rid, LOC["A-01-02"], 110, 10, None, "10 adet kutu ezik")   # kabul edilen 100
stk_after = sq("RLM-6205", "A-01-02")
m5 = call(P_ANA, "rpc_goods_receive", rid, LOC["A-01-02"], 110, 10, None, "10 adet kutu ezik")   # cift tiklama
stk_after2 = sq("RLM-6205", "A-01-02")
gr = q("select ordered_qty, received_qty, damaged_qty, accepted_qty from goods_receipts where request_id=%s", (str(rid),))[0]
hist = one("select count(*) from v_history where ref_no=(select 'SA-' || lpad(request_no::text,4,'0') from purchase_requests where id=%s) and tx_type='mal_kabul'", (str(rid),)) if False else \
       as_user(SOR, "select count(*), max(delta) from v_history where tx_type='mal_kabul' and ref_no like 'SA-%%'")[1][0]
record("P-05", "Satin alma", "Mal kabul: yetkisiz depo/hasarli>teslim/sifir reddedilir; teslim 110, hasarli 10 -> stok +100; cift tiklama stogu tekrar artirmaz; hareket SA numarasiyla gorunur",
       "E_FORBIDDEN_WAREHOUSE; E_BAD_QTY x2; ok, stok +100, durum mal_kabul; duplicate; gecmiste SA referansi",
       f"{e(m1)}; {e(m2)}; {e(m3)}; {m4[0]}, stok {stk_now:.0f}->{stk_after:.0f}; dup={m5[1].get('duplicate')}, stok={stk_after2:.0f}; makbuz={gr}; gecmis={hist}",
       m1 == ("err", "E_FORBIDDEN_WAREHOUSE") and m2 == ("err", "E_BAD_QTY") and m3 == ("err", "E_BAD_QTY") and m4[0] == "ok" and stk_after == stk_now + 100
       and m5[1]["duplicate"] and stk_after2 == stk_after and [float(x) for x in gr] == [120, 110, 10, 100] and st_of("purchase_requests", rid) == "mal_kabul" and hist[0] >= 1)

# P-06 sorumlu mal kabul onayi -> tamamlandi
ap1 = call(P_ANA, "rpc_receipt_approve", rid); ap2 = call(SOR, "rpc_receipt_approve", rid); ap3 = call(SOR, "rpc_receipt_approve", rid)
evs = [x[0] for x in q("select status from purchase_events where request_id=%s order by seq", (str(rid),))]
record("P-06", "Satin alma", "Mal kabulu yalniz sorumlu onaylar; tamamlandi; tum asamalar sirayla kayitli",
       "personel E_FORBIDDEN_ROLE; sorumlu ok; tekrar duplicate; olaylar talep..tamamlandi", f"{e(ap1)}; {ap2[0]}; dup={ap3[1].get('duplicate')}; {evs}",
       ap1 == ("err", "E_FORBIDDEN_ROLE") and ap2[0] == "ok" and ap3[1]["duplicate"] and st_of("purchase_requests", rid) == "tamamlandi"
       and evs[0] == "talep" and evs[-1] == "tamamlandi" and "onaylandi" in evs and "tedarikci_secildi" in evs and "siparis_olusturuldu" in evs and "siparis_verildi" in evs and "teslimat_bekleniyor" in evs and "mal_kabul" in evs)

# P-07 satin alma personeli yetkileri: tum stoku okur, dogrudan yazamaz, hareket gecmisini gormez
sa_stock = as_user(SATIN, "select count(distinct warehouse_code) from v_stock_overview")[1][0][0]
sa_w = [as_user(SATIN, "update stock set quantity=9999"), as_user(SATIN, "insert into purchase_requests(product_id,quantity,entered_qty,entered_unit,reason,created_by) select id,1,1,'adet','xxx',%s from products limit 1", (str(SATIN),)),
        as_user(SATIN, "update purchase_orders set unit_price=0.01"), as_user(SATIN, "update goods_receipts set received_qty=999")]
blocked = [(x[0] == "err" or x[1] == 0) for x in sa_w]
hist_n = as_user(SATIN, "select count(*) from v_history")[1][0][0]
crit = as_user(SATIN, "select count(*) from v_critical_stock")[1][0][0]
record("P-07", "Rol", "Satin alma personeli: tum depolarin stogunu okur, kritik stogu gorur; stok/siparis/mal kabul tablolarina dogrudan yazamaz; hareket gecmisini gormez",
       "2 depo; 4 yazma engellenir; gecmis 0; kritik > 0", f"depo={sa_stock}; engel={blocked}; gecmis={hist_n}; kritik={crit}",
       sa_stock == 2 and all(blocked) and hist_n == 0 and crit > 0)

# P-08 personel tedarikci/teklif bilgisini goremez; yonetici izler
ps = as_user(P_ANA, "select (select count(*) from suppliers), (select count(*) from supplier_quotes)")[1][0]
ys = as_user(YON, "select (select count(*) from suppliers), (select count(*) from purchase_requests)")[1][0]
record("P-08", "Rol", "Personel tedarikci ve teklif tablolarini goremez; yonetici satin alma kayitlarini izleyebilir",
       "personel 0/0; yonetici >0", f"personel={ps}; yonetici={ys}", tuple(ps) == (0, 0) and ys[0] > 0 and ys[1] > 0)

# P-09 geciken siparis uyarisi + eksik teslimat
rid2, _ = pr_new(P_ANA, "YAG-HID46", 100, "lt", "Hidrolik yag azaldi", "acil")
call(SOR, "rpc_pr_approve", rid2); qq = call(SATIN, "rpc_quote_add", rid2, S2, 30, 3, None); call(SATIN, "rpc_quote_select", qq[1]["quote_id"])
call(SATIN, "rpc_order_create", rid2, 100, 30, datetime.date.today() + datetime.timedelta(days=3), None, None)
call(SATIN, "rpc_order_advance", rid2, "siparis_verildi"); call(SATIN, "rpc_order_advance", rid2, "teslimat_bekleniyor")
q("update purchase_orders set order_date = current_date - 10, expected_date = current_date - 2 where request_id=%s", (str(rid2),))   # sureyi gecir (yalniz test)
al_s = as_user(SATIN, "select count(*) from v_alerts where kind='geciken_siparis'")[1][0][0]
al_m = as_user(SOR, "select count(*) from v_alerts where kind='geciken_siparis'")[1][0][0]
al_p = as_user(P_ANA, "select count(*) from v_alerts where kind='geciken_siparis'")[1][0][0]
call(P_ANA, "rpc_goods_receive", rid2, LOC["A-02-01"], 80, 5, None, "Eksik teslimat")
short = as_user(SATIN, "select is_short, received_qty, ordered_qty, is_late from v_purchase_requests where id=%s", (str(rid2),))[1][0]
record("P-09", "Satin alma", "Geciken siparis uyarisi satin alma/sorumluda gorunur, personelde gorunmez; eksik teslimat (80/100) isaretlenir",
       "satin=1, sorumlu=1, personel=0; is_short=true", f"satin={al_s}, sorumlu={al_m}, personel={al_p}; kisa={short}", al_s == 1 and al_m == 1 and al_p == 0 and short[0] is True and float(short[1]) == 80)

# P-10 satin alma iptali yalniz sorumlu ve yalniz siparis verilmeden once
rid3, _ = pr_new(P_BOA, "SMN-M10", 200, "adet", "Somun azaldi", "normal")
x = [call(P_BOA, "rpc_pr_cancel", rid3, "iptal"), call(SOR, "rpc_pr_cancel", rid3, ""), call(SOR, "rpc_pr_cancel", rid3, "Ihtiyac ortadan kalkti")]
x2 = call(SOR, "rpc_pr_approve", rid3)
x3 = call(SOR, "rpc_pr_cancel", rid, "tamamlanmis talep iptali")
record("P-10", "Satin alma", "Talep iptali: personel reddedilir, gerekcesiz reddedilir, sorumlu iptal eder; iptal/tamamlanmis talep tekrar islenemez",
       "E_FORBIDDEN_ROLE; E_REASON_REQUIRED; ok; E_REQUEST_CLOSED; E_BAD_STATE", f"{e(x[0])}; {e(x[1])}; {x[2][0]}; {e(x2)}; {e(x3)}",
       x[0] == ("err", "E_FORBIDDEN_ROLE") and x[1] == ("err", "E_REASON_REQUIRED") and x[2][0] == "ok" and x2 == ("err", "E_REQUEST_CLOSED") and x3 == ("err", "E_BAD_STATE"))

# P-11 tedarikci yonetimi
sup = call(SATIN, "rpc_supplier_save", None, "Yeni Tedarikci Ltd.", "Ali Veli", "0555 000 00 00", "ali@yeni.example", "Bursa", True)
dup = call(SATIN, "rpc_supplier_save", None, "yeni tedarikci ltd.", None, None, None, None, True)
bad = call(SATIN, "rpc_supplier_save", None, "Hatali Eposta", None, None, "eposta-degil", None, True)
ed = call(SATIN, "rpc_supplier_save", sup[1]["supplier_id"], "Yeni Tedarikci Ltd.", "Ali Veli", "0555 111 11 11", "ali@yeni.example", "Bursa/Nilufer", True)
ph = one("select phone from suppliers where id=%s", (str(sup[1]["supplier_id"]),))
record("P-11", "Satin alma", "Tedarikci ekleme/duzenleme: ayni ad (buyuk/kucuk harf) ve gecersiz e-posta reddedilir",
       "ok; E_SUPPLIER_EXISTS; E_BAD_EMAIL; duzenleme ok", f"{sup[0]}; {e(dup)}; {e(bad)}; {ed[0]}, telefon={ph}",
       sup[0] == "ok" and dup == ("err", "E_SUPPLIER_EXISTS") and bad == ("err", "E_BAD_EMAIL") and ed[0] == "ok" and ph == "0555 111 11 11")

# U-01 kullanici yonetimi: yeni rol, departman; yalniz yonetici
NEW = mk_user("yeni_satin@t.test", "Yeni Satin Alma")
u1 = call(SOR, "rpc_user_set_access", str(NEW), True, "satin_alma", [], "Satin Alma")
u2 = call(YON, "rpc_user_set_access", str(NEW), True, "satin_alma", [], "Satin Alma")
u3 = call(YON, "rpc_user_set_access", str(NEW), True, "tedarikci", [], None)
prof = q("select role, department, is_active from profiles where id=%s", (str(NEW),))[0]
uw = one("select count(*) from user_warehouses where user_id=%s", (str(NEW),))
ok_sup = call(NEW, "rpc_supplier_save", None, "Yeni Rol Tedarikcisi", None, None, None, None, True)
bad_in = call(NEW, "rpc_stock_in", PID["RLM-6204"], LOC["A-01-02"], 1, "adet", key(), None)
record("U-01", "Rol", "Yonetici yeni 'satin alma personeli' rolunu atar (depo yetkisi verilmez); yalnizca satin alma yetkileri calisir",
       "sorumlu E_FORBIDDEN_ROLE; yonetici ok; gecersiz rol E_BAD_ROLE; rol satin_alma/departman; tedarikci ok; stok girisi E_FORBIDDEN_ROLE",
       f"{e(u1)}; {u2[0]}; {e(u3)}; {prof}; depo={uw}; {ok_sup[0]}; {e(bad_in)}",
       u1 == ("err", "E_FORBIDDEN_ROLE") and u2[0] == "ok" and u3 == ("err", "E_BAD_ROLE") and prof == ("satin_alma", "Satin Alma", True) and uw == 0
       and ok_sup[0] == "ok" and bad_in == ("err", "E_FORBIDDEN_ROLE"))

# U-02 urun stoku tum depolarda (satin alma talebi olusturulurken)
all_ = call(P_ANA, "rpc_stock_in", PID["RLM-6204"], LOC["A-01-02"], 1, "adet", key(), None)
sa = as_user(P_ANA, "select warehouse_code, quantity from product_stock_all(%s)", (str(PID["RLM-6204"]),))[1]
anon = as_user(None, "select count(*) from product_stock_all(%s)", (str(PID["RLM-6204"]),), role="anon")
record("U-02", "Satin alma", "Personel urunun TUM depolardaki stogunu gorebilir (ihtiyac kontrolu); giris yapmamis kullanici goremez",
       "ANA ve BOA satirlari; anon reddedilir", f"{sa}; {anon[0]}", sorted(x[0] for x in sa) == ["ANA", "BOA"] and anon[0] == "err")

# W-10 defter mutabakati + transfer/satin alma bagimsizligi
bad = q("""select count(*) from stock s left join (select product_id, location_id, sum(delta) d from stock_transactions group by 1,2) t
           using (product_id, location_id) where s.quantity <> coalesce(t.d,0)""")[0][0]
mixed = q("select count(*) from stock_transactions where transfer_id is not null and purchase_id is not null")[0][0]
orph = q("select count(*) from stock_transactions where tx_type='mal_kabul' and (purchase_id is null or transfer_id is not null)")[0][0]
orph2 = q("select count(*) from stock_transactions where tx_type like 'transfer_%%' and (transfer_id is null or purchase_id is not null)")[0][0]
record("W-10", "Veri tutarliligi", "Tum is akislarindan sonra stok = hareket defteri toplami; hicbir hareket hem transfere hem satin almaya bagli degil; mal kabul yalniz satin almaya, transfer hareketleri yalniz transfere bagli",
       "uyumsuz=0, karisik=0, yetim=0", f"uyumsuz={bad}, karisik={mixed}, mal_kabul_hata={orph}, transfer_hata={orph2}", bad == 0 and mixed == 0 and orph == 0 and orph2 == 0)

npass = sum(r["passed"] for r in RESULTS)
here = os.path.dirname(os.path.abspath(__file__))
json.dump(RESULTS, open(os.path.join(here, "workflow_results.json"), "w"), ensure_ascii=False, indent=2)
print(f"\nOZET: {npass}/{len(RESULTS)} gecti")
sys.exit(0 if npass == len(RESULTS) else 1)
