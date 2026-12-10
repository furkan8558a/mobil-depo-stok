#!/usr/bin/env python3
"""
Veritabani katmani test paketi (gercek PostgreSQL 16, Supabase auth.uid()/rol modeli taklit edilir).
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
P_MAM = mk_user("p_mam@t.test", "Personel MAM")
P_ANA2 = mk_user("p_ana2@t.test", "Personel ANA-2")
# yeni hesaplar PASIF dogar (guvenli varsayilan): TC-27 icin P_NEW'i pasif birakiyoruz, digerlerini etkinlestiriyoruz
P_NEW = mk_user("yeni_kayit@t.test", "Kendi kendine kayit olan")
q("update public.profiles set is_active=true where id in (%s,%s,%s,%s)", tuple(str(x) for x in (SOR, P_ANA, P_MAM, P_ANA2)))
q("update public.profiles set role='sorumlu' where id=%s", (str(SOR),))
ana = one("select id from warehouses where code='ANA'"); mam = one("select id from warehouses where code='BOA'")
for u, w in [(P_ANA, ana), (P_MAM, mam), (P_ANA2, ana)]:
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

# ======================= TESTLER =======================

# TC-01 Normal: stok girisi
b0 = stock("RLM-6204", "A-01-02")
st, r = call(P_ANA, "rpc_stock_in", PID["RLM-6204"], LOC["A-01-02"], 10, "adet", key(), "Tedarikci irsaliye 123")
tx_user = one("select user_id from stock_transactions where id=%s", (r["transaction_id"],)) if st == "ok" else None
record("TC-01", "Ana akis", "Personel stok girisi yapar; stok artar, hareket kullaniciyla kaydedilir",
       "stok 60 -> 70, hareket kaydi user_id=personel", f"stok {b0:.0f} -> {stock('RLM-6204','A-01-02'):.0f}, user_ok={str(tx_user)==str(P_ANA)}",
       st == "ok" and stock("RLM-6204", "A-01-02") == b0 + 10 and str(tx_user) == str(P_ANA))

# TC-02 Normal: stok cikisi
b0 = stock("RLM-6204", "A-01-02")
st, r = call(P_ANA, "rpc_stock_out", PID["RLM-6204"], LOC["A-01-02"], 5, "adet", key(), None, "tuketim")
record("TC-02", "Ana akis", "Personel stok cikisi yapar; stok azalir", "stok 70 -> 65",
       f"stok {b0:.0f} -> {stock('RLM-6204','A-01-02'):.0f}", st == "ok" and stock("RLM-6204", "A-01-02") == b0 - 5)

# TC-02b Madde 6: cikis nedeni zorunlu
b0 = stock("RLM-6204", "A-01-02"); n0 = ntx()
x1 = call(P_ANA, "rpc_stock_out", PID["RLM-6204"], LOC["A-01-02"], 1, "adet", key(), None)                       # neden yok
x2 = call(P_ANA, "rpc_stock_out", PID["RLM-6204"], LOC["A-01-02"], 1, "adet", key(), None, "bilinmeyen")          # gecersiz neden
x3 = call(P_ANA, "rpc_stock_out", PID["RLM-6204"], LOC["A-01-02"], 1, "adet", key(), "x", "diger")                # diger + aciklama yok
kk = key(); x4 = call(P_ANA, "rpc_stock_out", PID["RLM-6204"], LOC["A-01-02"], 1, "adet", kk, "Fire tespiti", "fire_hurda")
rc = one("select reason_code from stock_transactions where idempotency_key=%s", (kk,)); hv = one("select reason_code from v_history where id=(select id from stock_transactions where idempotency_key=%s)", (kk,)) if False else rc
record("TC-02b", "Madde 6", "Stok cikisinda neden zorunlu; 'diger' icin aciklama zorunlu; neden kayda islenir",
       "E_REASON_REQUIRED x3 (stok ve hareket sabit); gecerli neden ok ve reason_code=fire_hurda",
       f"{x1[1]}, {x2[1]}, {x3[1]}; {x4[0]}, reason_code={rc}, yeni hareket={ntx()-n0}, stok {b0:.0f}->{stock('RLM-6204','A-01-02'):.0f}",
       x1 == ("err", "E_REASON_REQUIRED") and x2 == ("err", "E_REASON_REQUIRED") and x3 == ("err", "E_REASON_REQUIRED") and x4[0] == "ok"
       and rc == "fire_hurda" and ntx() == n0 + 1 and stock("RLM-6204", "A-01-02") == b0 - 1)

# TC-02c Madde 15: 2FA acik hesap kod girmeden (aal1) islem yapamaz; aal2 ile yapar; 2FA'siz hesap etkilenmez
q("insert into auth.mfa_factors(user_id,status) values (%s,'verified')", (str(P_ANA),))
def call_aal(uid, aal, fn, *args):
    conn = connect()
    try:
        cur = conn.cursor(); cur.execute("set local role authenticated")
        cur.execute("select set_config('request.jwt.claims', %s, true)", (json.dumps({"sub": str(uid), "aal": aal}),))
        ph = ",".join(["%s"] * len(args)); cur.execute(f"select public.{fn}({ph})", args); r = cur.fetchone()[0]; conn.commit(); return ("ok", r)
    except Exception as e:
        conn.rollback(); return ("err", err_code(e))
    finally:
        conn.close()
n0 = ntx()
a1 = call_aal(P_ANA, "aal1", "rpc_stock_out", PID["RLM-6204"], LOC["A-01-02"], 1, "adet", key(), None, "tuketim")
a2 = call_aal(P_ANA, "aal2", "rpc_stock_out", PID["RLM-6204"], LOC["A-01-02"], 1, "adet", key(), None, "tuketim")
q("delete from auth.mfa_factors where user_id=%s", (str(P_ANA),))
a3 = call_aal(P_ANA, "aal1", "rpc_stock_out", PID["RLM-6204"], LOC["A-01-02"], 1, "adet", key(), None, "tuketim")
record("TC-02c", "Madde 15", "2FA acik hesap kod girmeden islem yapamaz; kodla yapar; 2FA kapaliysa normal calisir",
       "aal1+2FA: E_UNAUTHENTICATED; aal2: ok; 2FA kapali aal1: ok (toplam 2 yeni hareket)",
       f"{a1}, {a2[0]}, {a3[0]}, yeni hareket={ntx()-n0}",
       a1 == ("err", "E_UNAUTHENTICATED") and a2[0] == "ok" and a3[0] == "ok" and ntx() == n0 + 2)

# TC-03 SEN-02 Cikis > stok
b0 = stock("RLM-6204", "A-01-02"); n0 = ntx()
st, r = call(P_ANA, "rpc_stock_out", PID["RLM-6204"], LOC["A-01-02"], 9999, "adet", key(), None, "tuketim")
record("TC-03", "SEN-02", "Mevcut stoktan buyuk cikis engellenir", "E_INSUFFICIENT_STOCK, stok ve hareket sayisi degismez",
       f"{r}, stok={stock('RLM-6204','A-01-02'):.0f}, yeni hareket={ntx()-n0}",
       (st, r) == ("err", "E_INSUFFICIENT_STOCK") and stock("RLM-6204", "A-01-02") == b0 and ntx() == n0)

# TC-04 SEN-03/04 Ayni anahtarla ardisik tekrar (cift tiklama / baglanti kopup yeniden gonderim)
k = key(); b0 = stock("CIV-M10", "A-01-01"); n0 = ntx()
r1 = call(P_ANA, "rpc_stock_out", PID["CIV-M10"], LOC["A-01-01"], 100, "adet", k, None, "tuketim")
r2 = call(P_ANA, "rpc_stock_out", PID["CIV-M10"], LOC["A-01-01"], 100, "adet", k, None, "tuketim")
record("TC-04", "SEN-03, SEN-04", "Ayni islem anahtariyla ikinci gonderim stogu tekrar dusmez",
       "ikinci cagri duplicate=true; stok yalniz 1 kez -100; tek hareket kaydi",
       f"duplicate={r2[1].get('duplicate') if r2[0]=='ok' else r2}, stok {b0:.0f}->{stock('CIV-M10','A-01-01'):.0f}, hareket={ntx()-n0}",
       r1[0] == "ok" and r2[0] == "ok" and r2[1]["duplicate"] is True and stock("CIV-M10", "A-01-01") == b0 - 100 and ntx() - n0 == 1
       and r1[1]["transaction_id"] == r2[1]["transaction_id"])

# TC-05 SEN-03 Esanli ayni anahtar (10 es zamanli istek)
k = key(); b0 = stock("SMN-M10", "A-01-01"); n0 = ntx(); out = []
def w1():
    out.append(call(P_ANA, "rpc_stock_out", PID["SMN-M10"], LOC["A-01-01"], 50, "adet", k, None, "tuketim"))
ths = [threading.Thread(target=w1) for _ in range(10)]
[t.start() for t in ths]; [t.join() for t in ths]
okc = sum(1 for s, r in out if s == "ok"); newc = sum(1 for s, r in out if s == "ok" and not r["duplicate"])
record("TC-05", "SEN-03, SEN-04", "10 es zamanli ayni anahtarli istek: yalniz biri islenir",
       "10 cagri basarili, 1 yeni islem, stok -50, 1 hareket",
       f"basarili={okc}, yeni={newc}, stok {b0:.0f}->{stock('SMN-M10','A-01-01'):.0f}, hareket={ntx()-n0}",
       okc == 10 and newc == 1 and stock("SMN-M10", "A-01-01") == b0 - 50 and ntx() - n0 == 1)

# TC-06 SEN-05 Son stok icin iki kullanici ayni anda
call(SOR, "rpc_count_adjust", PID["RLM-6205"], LOC["A-01-02"], 10, "Test hazirligi: sayim ile stok 10'a esitlendi", key())   # defteri bozmadan yasal yoldan
out = []
def w2(u): out.append(call(u, "rpc_stock_out", PID["RLM-6205"], LOC["A-01-02"], 8, "adet", key(), None, "tuketim"))
ths = [threading.Thread(target=w2, args=(u,)) for u in (P_ANA, P_ANA2)]
[t.start() for t in ths]; [t.join() for t in ths]
codes = sorted(r if s == "err" else "ok" for s, r in out)
record("TC-06", "SEN-05", "Iki kullanici ayni anda stoktan 8'er adet cikarir (stok 10)",
       "biri basarili, digeri E_INSUFFICIENT_STOCK; son stok 2; negatif yok",
       f"{codes}, son stok={stock('RLM-6205','A-01-02'):.0f}",
       codes == ["E_INSUFFICIENT_STOCK", "ok"] and stock("RLM-6205", "A-01-02") == 2)

# TC-07 SEN-05 Yuk testi: 40 es zamanli giris/cikis; defter (ledger) mutabakati
b0 = stock("CIV-M10", "B-01-01"); out = []
def w3(i):
    u = P_MAM
    fn = "rpc_stock_in" if i % 2 == 0 else "rpc_stock_out"
    out.append((fn, call(u, fn, PID["CIV-M10"], LOC["B-01-01"], 3, "adet", key(), None, *(["tuketim"] if fn == "rpc_stock_out" else []))))
ths = [threading.Thread(target=w3, args=(i,)) for i in range(40)]
[t.start() for t in ths]; [t.join() for t in ths]
ins = sum(1 for f, (s, r) in out if f == "rpc_stock_in" and s == "ok"); outs = sum(1 for f, (s, r) in out if f == "rpc_stock_out" and s == "ok")
expected = b0 + 3 * ins - 3 * outs
record("TC-07", "SEN-05", "40 es zamanli islem (20 giris/20 cikis) sonrasi stok = baslangic + toplam hareket",
       f"stok = {b0:.0f} + 3*girisler - 3*cikislar", f"giris={ins}, cikis={outs}, stok={stock('CIV-M10','B-01-01'):.0f}, beklenen={expected:.0f}",
       stock("CIV-M10", "B-01-01") == expected)

# TC-08 SEN-08 Transfer: talep -> onay -> hazirlik -> sevkiyat -> teslim ; stok yalniz sevkiyatta ve teslimde degisir
tot0 = stock("CIV-M10", "A-01-01") + stock("CIV-M10", "B-01-01")
src0 = stock("CIV-M10", "A-01-01"); dst0 = stock("CIV-M10", "B-01-01")
tid, rq = tr_req(P_ANA, "CIV-M10", "A-01-01", "B-01-01", 2, "koli", note="Bakim hattina")
s_req = (stock("CIV-M10", "A-01-01"), stock("CIV-M10", "B-01-01"))
st_a = call(SOR, "rpc_transfer_approve", tid); s_app = (stock("CIV-M10", "A-01-01"), stock("CIV-M10", "B-01-01"))
st_p = call(P_ANA, "rpc_transfer_prepare", tid); s_prep = (stock("CIV-M10", "A-01-01"), stock("CIV-M10", "B-01-01"))
st_s = call(P_ANA, "rpc_transfer_ship", tid)
mid = stock("CIV-M10", "A-01-01") + stock("CIV-M10", "B-01-01")
in_transit = float(one("select coalesce(sum(qty),0) from v_transit_stock where sku='CIV-M10'") or 0)
st2, r2 = call(P_MAM, "rpc_transfer_receive", tid)
tot1 = stock("CIV-M10", "A-01-01") + stock("CIV-M10", "B-01-01")
unchanged = s_req == s_app == s_prep == (src0, dst0)
record("TC-08", "SEN-08, SEN-10", "Transfer (2 koli=200 adet) 5 asama: talep/onay/hazirlik stogu degistirmez; sevkiyatta kaynaktan duser; teslimde hedefe eklenir",
       "ilk 3 asamada stok sabit; sevkiyatta kaynak -200, transferdeki stok=200; teslim sonrasi toplam eski degerine doner (cift sayim yok)",
       f"sabit={unchanged}; sevkiyatta fark={tot0-mid:.0f}, transferdeki={in_transit:.0f}; teslim sonrasi fark={tot0-tot1:.0f}, durum={tr_status(tid)}",
       rq[0] == "ok" and unchanged and st_s[0] == "ok" and tot0 - mid == 200 and in_transit == 200 and st2 == "ok" and tot0 == tot1
       and tr_status(tid) == "teslim_alindi" and stock("CIV-M10", "A-01-01") == src0 - 200 and stock("CIV-M10", "B-01-01") == dst0 + 200)

# TC-09 SEN-08 Teslim alma iki kez
b0 = stock("CIV-M10", "B-01-01")
st, r = call(P_MAM, "rpc_transfer_receive", tid)
record("TC-09", "SEN-03, SEN-08", "Ayni transfer ikinci kez teslim alinirsa stok tekrar eklenmez",
       "duplicate=true; hedef stok degismez", f"{'duplicate=' + str(r.get('duplicate')) if st=='ok' else r}, hedef stok {b0:.0f}->{stock('CIV-M10','B-01-01'):.0f}",
       st == "ok" and r["duplicate"] is True and stock("CIV-M10", "B-01-01") == b0)

# TC-10 SEN-06 Hedef depo yetkisi olmayan kullanici teslim alamaz
tid2, rq2 = tr_req(P_ANA, "RLM-6204", "A-01-02", "B-01-02", 3)
tr_to_ship(P_ANA, tid2)
st2, r2 = call(P_ANA2, "rpc_transfer_receive", tid2)
record("TC-10", "SEN-06, SEN-08", "Hedef depoda yetkisi olmayan personel transferi teslim alamaz",
       "E_FORBIDDEN_WAREHOUSE; transfer 'sevkiyatta' kalir", f"{r2}, durum={tr_status(tid2)}",
       (st2, r2) == ("err", "E_FORBIDDEN_WAREHOUSE") and tr_status(tid2) == "sevkiyatta")

# TC-11 SEN-08 Iptal: personel yapamaz, sorumlu yapar ve sevkiyattaki stok kaynaga doner
b0 = stock("RLM-6204", "A-01-02")
s1 = call(P_ANA, "rpc_transfer_cancel", tid2, "Yanlis raf")
s2 = call(SOR, "rpc_transfer_cancel", tid2, "")
s3 = call(SOR, "rpc_transfer_cancel", tid2, "Hedef depo teslim almadi")
record("TC-11", "SEN-08, SEN-09", "Transfer iptali: personel reddedilir, gerekcesiz reddedilir, sorumlu iptal edince stok kaynaga doner",
       "E_FORBIDDEN_ROLE; E_REASON_REQUIRED; ok ve stok +3", f"{s1[1] if s1[0]=='err' else 'ok'}; {s2[1] if s2[0]=='err' else 'ok'}; {s3[0]}, stok {b0:.0f}->{stock('RLM-6204','A-01-02'):.0f}",
       s1 == ("err", "E_FORBIDDEN_ROLE") and s2 == ("err", "E_REASON_REQUIRED") and s3[0] == "ok" and stock("RLM-6204", "A-01-02") == b0 + 3)

# TC-12 SEN-10 Birim hatalari
rs = [call(P_ANA, "rpc_stock_in", PID["RLM-6204"], LOC["A-01-02"], 1, "varil", key(), None),       # tanimsiz birim
      call(P_ANA, "rpc_stock_in", PID["RLM-6204"], LOC["A-01-02"], 1.5, "adet", key(), None),      # adet kesirli olamaz
      call(P_ANA, "rpc_stock_in", PID["RLM-6204"], LOC["A-01-02"], 1.5, "koli", key(), None)]      # 1.5 koli = 30 adet -> gecerli
record("TC-12", "SEN-10", "Birim kontrolu: tanimsiz birim ve kesirli adet reddedilir; 1.5 koli=30 adet kabul edilir",
       "E_BAD_UNIT; E_BAD_QTY; ok", " ; ".join(x[1] if x[0] == "err" else "ok" for x in rs),
       rs[0] == ("err", "E_BAD_UNIT") and rs[1] == ("err", "E_BAD_QTY") and rs[2][0] == "ok")

# TC-13 SEN-11 Hatali miktar
rs = [call(P_ANA, "rpc_stock_in", PID["RLM-6204"], LOC["A-01-02"], 0, "adet", key(), None),
      call(P_ANA, "rpc_stock_in", PID["RLM-6204"], LOC["A-01-02"], -5, "adet", key(), None),
      call(P_ANA, "rpc_stock_in", PID["RLM-6204"], LOC["A-01-02"], 50000000, "adet", key(), None),
      call(P_ANA, "rpc_stock_in", PID["RLM-6204"], LOC["A-01-02"], None, "adet", key(), None)]
record("TC-13", "SEN-11", "Sifir, negatif, asiri buyuk ve bos miktar reddedilir", "4 x E_BAD_QTY",
       " ; ".join(x[1] if x[0] == "err" else "ok" for x in rs), all(x == ("err", "E_BAD_QTY") for x in rs))

# TC-14 SEN-01 Bilinmeyen urun
st, r = call(P_ANA, "rpc_stock_out", str(uuid.uuid4()), LOC["A-01-02"], 1, "adet", key(), None, "tuketim")
record("TC-14", "SEN-01", "Sistemde olmayan urun icin islem reddedilir", "E_PRODUCT_NOT_FOUND", r, (st, r) == ("err", "E_PRODUCT_NOT_FOUND"))

# TC-15 SEN-06 Yetkisiz depoda islem (MAM personeli ANA'da)
b0 = stock("RLM-6204", "A-01-02")
st, r = call(P_MAM, "rpc_stock_out", PID["RLM-6204"], LOC["A-01-02"], 1, "adet", key(), None, "tuketim")
record("TC-15", "SEN-06", "Atanmamis depoda islem yapilamaz", "E_FORBIDDEN_WAREHOUSE, stok degismez", f"{r}, stok {b0:.0f}->{stock('RLM-6204','A-01-02'):.0f}",
       (st, r) == ("err", "E_FORBIDDEN_WAREHOUSE") and stock("RLM-6204", "A-01-02") == b0)

# TC-16 SEN-06 Pasif raf
q("update locations set is_active=false where code='B-01-02'")
st, r = call(P_MAM, "rpc_stock_in", PID["CIV-M10"], LOC["B-01-02"], 1, "adet", key(), None)
_, (st_b, r_b) = tr_req(P_ANA, "RLM-6204", "A-01-02", "B-01-02", 1)
q("update locations set is_active=true where code='B-01-02'")
record("TC-16", "SEN-06", "Pasif rafa giris / pasif rafa transfer reddedilir", "2 x E_LOCATION_INACTIVE", f"{r}; {r_b}",
       (st, r) == ("err", "E_LOCATION_INACTIVE") and (st_b, r_b) == ("err", "E_LOCATION_INACTIVE"))

# TC-17 SEN-14 Kaynak ve hedef ayni depo
_, (st, r) = tr_req(P_ANA, "RLM-6204", "A-01-02", "A-01-01", 1)
record("TC-17", "SEN-14", "Kaynak ve hedef ayni depo ise transfer talebi reddedilir", "E_SAME_WAREHOUSE", r, (st, r) == ("err", "E_SAME_WAREHOUSE"))

# TC-18 SEN-07 Sayim farki
sysq = stock("YAG-HID46", "A-02-01")
a = call(P_ANA, "rpc_count_adjust", PID["YAG-HID46"], LOC["A-02-01"], 240, "fire", key())             # personel yapamaz
b = call(SOR, "rpc_count_adjust", PID["YAG-HID46"], LOC["A-02-01"], sysq - 12.5, "", key())         # gerekcesiz
c = call(SOR, "rpc_count_adjust", PID["YAG-HID46"], LOC["A-02-01"], sysq - 12.5, "Sizinti / fire tespiti", key())
rec = one("select diff from stock_counts order by created_at desc limit 1")
record("TC-18", "SEN-07, SEN-09", "Sayim duzeltme: personel reddedilir, gerekcesiz reddedilir, sorumlu ile fark -12.5 lt islenir",
       "E_FORBIDDEN_ROLE; E_REASON_REQUIRED; ok, sayim kaydi diff=-12.5, stok guncellenir",
       f"{a[1] if a[0]=='err' else 'ok'}; {b[1] if b[0]=='err' else 'ok'}; {c[0]}, diff={rec}, stok={stock('YAG-HID46','A-02-01')}",
       a == ("err", "E_FORBIDDEN_ROLE") and b == ("err", "E_REASON_REQUIRED") and c[0] == "ok" and float(rec) == -12.5
       and stock("YAG-HID46", "A-02-01") == sysq - 12.5)

# TC-19 SEN-12 Oturumsuz / pasif kullanici
a = call(None, "rpc_stock_in", PID["RLM-6204"], LOC["A-01-02"], 1, "adet", key(), None)
q("update profiles set is_active=false where id=%s", (str(P_ANA2),))
b = call(P_ANA2, "rpc_stock_in", PID["RLM-6204"], LOC["A-01-02"], 1, "adet", key(), None)
q("update profiles set is_active=true where id=%s", (str(P_ANA2),))
record("TC-19", "SEN-12", "Oturumsuz veya pasife alinmis kullanici islem yapamaz", "2 x E_UNAUTHENTICATED", f"{a[1]}; {b[1]}",
       a == ("err", "E_UNAUTHENTICATED") and b == ("err", "E_UNAUTHENTICATED"))

# TC-20 SEN-13 RLS: istemci dogrudan tablolara yazmaya calisir
pid = str(PID["RLM-6204"]); loc = str(LOC["A-01-02"])
atk = {
 "stock UPDATE":        as_user(P_ANA, "update stock set quantity=99999 where product_id=%s", (pid,)),
 "stock INSERT":        as_user(P_ANA, "insert into stock(product_id,location_id,quantity) values (%s,%s,5)", (pid, str(LOC['B-01-01']))),
 "tx INSERT":           as_user(P_ANA, "insert into stock_transactions(tx_type,product_id,location_id,delta,balance_after,user_id) values ('giris',%s,%s,5,5,%s)", (pid, loc, str(P_ANA))),
 "profiles role UPDATE": as_user(P_ANA, "update profiles set role='sorumlu' where id=%s", (str(P_ANA),)),
 "user_warehouses INSERT": as_user(P_ANA, "insert into user_warehouses values (%s,%s)", (str(P_ANA), str(mam))),
 "products INSERT":     as_user(P_ANA, "insert into products(sku,name,base_unit) values ('HACK-001','x','adet')"),
}
blocked = {k: (v[0] == "err" or v[1] == 0) for k, v in atk.items()}
role_now = one("select role from profiles where id=%s", (str(P_ANA),))
record("TC-20", "SEN-13", "Personel tarayicidan tablolara dogrudan yazmayi dener (RLS/GRANT)", "6 deneme de engellenir; rol 'personel' kalir, stok 99999 olmaz",
       f"engellenen={sum(blocked.values())}/6, rol={role_now}, stok={stock('RLM-6204','A-01-02'):.0f}",
       all(blocked.values()) and role_now == "personel" and stock("RLM-6204", "A-01-02") < 1000)

# TC-21 SEN-13 Rol yukseltme: kayit sirasinda raw_user_meta_data.role='sorumlu' gonderilmisti (kurulumda)
r = one("select role from profiles where id in (select id from auth.users where email='p_ana@t.test')")
record("TC-21", "SEN-13", "Kayit metadata'sinda role='sorumlu' gonderilse bile yeni hesap 'personel' olur", "role = personel", r, r == "personel")

# TC-22 SEN-13 anon rolu
a = as_user(None, "select count(*) from products", role="anon")
b = as_user(None, "select public.rpc_stock_in(%s,%s,1,'adet','anon-key-0001',null)", (pid, loc), role="anon")
record("TC-22", "SEN-13", "Giris yapmamis (anon) kullanici veri okuyamaz ve RPC cagiramaz", "2 x izin reddedildi",
       f"{a[1] if a[0]=='err' else 'okundu'}; {b[1] if b[0]=='err' else 'cagrildi'}", a[0] == "err" and b[0] == "err")

# TC-23 Gorunurluk (RLS okuma kapsami)
v_p = as_user(P_MAM, "select count(*) from v_stock_overview where warehouse_code='ANA'")
v_s = as_user(SOR, "select count(*) from v_stock_overview where warehouse_code='ANA'")
h_p = as_user(P_ANA, "select count(distinct user_id) from v_history where user_id is not null")
crit_p = as_user(P_ANA, "select count(*) from v_critical_stock"); crit_s = as_user(SOR, "select count(*) from v_critical_stock")
record("TC-23", "Rol yetkisi", "Gorunurluk: MAM personeli ANA stokunu goremez; personel yalniz kendi hareketlerini gorur; kritik uyari yalniz sorumluda",
       "MAM->ANA=0; sorumlu>0; personel gecmisinde 1 kullanici; kritik personel=0, sorumlu>0",
       f"MAM->ANA={v_p[1][0][0]}; sorumlu={v_s[1][0][0]}; kullanici={h_p[1][0][0]}; kritik p={crit_p[1][0][0]} s={crit_s[1][0][0]}",
       v_p[1][0][0] == 0 and v_s[1][0][0] > 0 and h_p[1][0][0] == 1 and crit_p[1][0][0] == 0 and crit_s[1][0][0] > 0)

# TC-24 Denetim izi degistirilemez
a = as_user(None, "select 1")  # no-op
try:
    q("update stock_transactions set delta=0 where id=(select id from stock_transactions limit 1)"); ok1 = False
except psycopg2.Error as e: ok1 = "E_IMMUTABLE" in str(e)
try:
    q("delete from stock_transactions where id=(select id from stock_transactions limit 1)"); ok2 = False
except psycopg2.Error as e: ok2 = "E_IMMUTABLE" in str(e)
record("TC-24", "Denetim", "Stok hareket kaydi tablo sahibi dahil degistirilemez/silinemez", "UPDATE ve DELETE E_IMMUTABLE ile reddedilir", f"update_engel={ok1}, delete_engel={ok2}", ok1 and ok2)

# TC-25 Negatif stok kontrol kisiti
try:
    q("update stock set quantity=-1 where product_id=%s and location_id=%s", (pid, loc)); ok = False
except psycopg2.Error as e: ok = e.pgcode == "23514"
record("TC-25", "SEN-02", "Veritabani duzeyinde negatif stok CHECK kisitiyla engellenir (son savunma hatti)", "check_violation (23514)", ok, ok)

# TC-26 Defter mutabakati: stock = sum(delta) tum (urun,konum) icin
bad = q("""select count(*) from stock s left join (select product_id, location_id, sum(delta) d from stock_transactions group by 1,2) t
           using (product_id, location_id) where s.quantity <> coalesce(t.d,0)""")[0][0]
neg = q("select count(*) from stock where quantity<0")[0][0]
record("TC-26", "Veri tutarliligi", "Tum testlerden sonra her stok satiri hareket defteri toplamina esit ve negatif stok yok",
       "uyumsuz satir=0, negatif=0", f"uyumsuz={bad}, negatif={neg}", bad == 0 and neg == 0)

# TC-27 Guvenli varsayilan: kendi kendine kayit olan hesap pasiftir ve hicbir veriye/islemye erisemez
q("insert into user_warehouses select %s, id from warehouses where code='ANA'", (str(P_NEW),))   # depo atansa bile pasif hesap erisemez
act = one("select is_active from profiles where id=%s", (str(P_NEW),))
a = as_user(P_NEW, "select count(*) from products"); b = as_user(P_NEW, "select count(*) from v_stock_overview")
c = call(P_NEW, "rpc_stock_in", PID["RLM-6204"], LOC["A-01-02"], 1, "adet", key(), None)
record("TC-27", "SEN-13", "Kendi kendine kayit olan hesap PASIF dogar; urun/stok okuyamaz, islem yapamaz (deposu atanmis olsa bile)",
       "is_active=false; urun sayisi 0; stok 0 satir; RPC E_UNAUTHENTICATED", f"is_active={act}; urun={a[1][0][0]}; stok={b[1][0][0]}; rpc={c[1]}",
       act is False and a[1][0][0] == 0 and b[1][0][0] == 0 and c == ("err", "E_UNAUTHENTICATED"))

# TC-28 Ayni anahtar + FARKLI icerik: sessizce ilk kaydi dondurmek yerine hata verir
k = key(); b0 = stock("RLM-6204", "A-01-02")
r1 = call(P_ANA, "rpc_stock_in", PID["RLM-6204"], LOC["A-01-02"], 3, "adet", k, None)
r2 = call(P_ANA, "rpc_stock_in", PID["RLM-6204"], LOC["A-01-02"], 4, "adet", k, None)      # ayni anahtar, farkli miktar
r3 = call(P_ANA, "rpc_stock_in", PID["RLM-6204"], LOC["A-01-02"], 3, "adet", k, None)      # ayni anahtar, ayni icerik
record("TC-28", "SEN-03", "Ayni islem anahtariyla FARKLI icerik reddedilir; ayni icerik duplicate doner",
       "ilk ok; farkli icerik E_KEY_REUSED; ayni icerik duplicate=true; stok yalniz +3",
       f"{r1[0]}; {r2[1] if r2[0]=='err' else 'ok?!'}; duplicate={r3[1].get('duplicate') if r3[0]=='ok' else r3}; stok {b0:.0f}->{stock('RLM-6204','A-01-02'):.0f}",
       r1[0] == "ok" and r2 == ("err", "E_KEY_REUSED") and r3[0] == "ok" and r3[1]["duplicate"] is True and stock("RLM-6204", "A-01-02") == b0 + 3)

# TC-29 DETERMINISTIK kilit testi: bir oturum satiri kilitleyip stoku 10 -> 3 degistirirken (commit oncesi) B islemi baslar.
#   Kilit VARSA: B bekler, commit sonrasi GUNCEL stogu (3) gorur -> E_INSUFFICIENT_STOCK.
#   Kilit YOKSA: B eski stogu (10) okur, 8 dusurup 2 yazar -> A'nin degisikligi ezilir (kayip guncelleme) -> ok + defter uyumsuz.
call(SOR, "rpc_count_adjust", PID["RLM-6205"], LOC["A-01-02"], 10, "Test hazirligi (TC-29): stok 10", key())
cA = connect(); cu = cA.cursor()
cu.execute("select quantity from stock where product_id=%s and location_id=%s for update", (str(PID["RLM-6205"]), str(LOC["A-01-02"])))   # kilit
res = {}
def wb():
    t0 = time.time(); res["r"] = call(P_ANA2, "rpc_stock_out", PID["RLM-6205"], LOC["A-01-02"], 8, "adet", key(), None, "tuketim"); res["dt"] = time.time() - t0
th = threading.Thread(target=wb); th.start(); time.sleep(1.5)
cu.execute("update stock set quantity=3, updated_at=now() where product_id=%s and location_id=%s", (str(PID["RLM-6205"]), str(LOC["A-01-02"])))
cu.execute("insert into stock_transactions(tx_type,product_id,location_id,delta,balance_after,user_id,note) values ('cikis',%s,%s,-7,3,%s,'TC-29 harici degisiklik')",
           (str(PID["RLM-6205"]), str(LOC["A-01-02"]), str(P_ANA)))
cA.commit(); cA.close(); th.join()
record("TC-29", "SEN-05", "Deterministik kilit testi: harici islem satiri kilitleyip stoku 10->3 yaparken B (8 cikis) beklemeli ve GUNCEL stogu gormeli",
       "B >= 1.3 sn bekler; E_INSUFFICIENT_STOCK (Mevcut: 3); stok 3 kalir (A'nin degisikligi ezilmez)",
       f"bekleme={res['dt']:.2f} sn; {res['r'][1]}; stok={stock('RLM-6205','A-01-02'):.0f}",
       res["dt"] >= 1.3 and res["r"] == ("err", "E_INSUFFICIENT_STOCK") and stock("RLM-6205", "A-01-02") == 3)

# TC-31 Kullanici yonetimi: YALNIZ yonetici; personel ve sorumlu yapamaz; kendini kilitleyemez; rol uygulamadan (personel tarafindan) degistirilemez
YON = mk_user("yonetici@t.test", "Yonetici"); q("update public.profiles set is_active=true, role='yonetici' where id=%s", (str(YON),))
q("update public.profiles set is_active=false where id=%s", (str(P_NEW),)); q("delete from user_warehouses where user_id=%s", (str(P_NEW),))
a = call(P_ANA, "rpc_user_set_access", str(P_NEW), True, "personel", [str(ana)])
a2 = call(SOR, "rpc_user_set_access", str(P_NEW), True, "personel", [str(ana)])
b = call(YON, "rpc_user_set_access", str(YON), False, "yonetici", [])
before = call(P_NEW, "rpc_stock_in", PID["RLM-6204"], LOC["A-01-02"], 1, "adet", key(), None)
c = call(YON, "rpc_user_set_access", str(P_NEW), True, "personel", [str(ana)])
after = call(P_NEW, "rpc_stock_in", PID["RLM-6204"], LOC["A-01-02"], 1, "adet", key(), None)
role_p = as_user(P_NEW, "update profiles set role='sorumlu' where id=%s", (str(P_NEW),))
d = call(YON, "rpc_user_set_access", str(uuid.uuid4()), True, "personel", [])
record("TC-31", "SEN-13", "Kullanici yonetimi yalniz yonetici: personel/sorumlu reddedilir; yonetici etkinlestirip depo atar; kendini kilitleyemez; rol istemciden degistirilemez",
       "E_FORBIDDEN_ROLE x2; E_SELF_LOCKOUT; etkinlestirme oncesi E_UNAUTHENTICATED, sonrasi ok; rol degisikligi engellenir; bilinmeyen kullanici E_USER_NOT_FOUND",
       f"{a[1]}; {a2[1]}; {b[1]}; once={before[1] if before[0]=='err' else 'ok'}, sonra={after[0]}; rol_engel={role_p[0]=='err' or role_p[1]==0}; {d[1]}",
       a == ("err", "E_FORBIDDEN_ROLE") and a2 == ("err", "E_FORBIDDEN_ROLE") and b == ("err", "E_SELF_LOCKOUT") and before == ("err", "E_UNAUTHENTICATED") and c[0] == "ok" and after[0] == "ok"
       and (role_p[0] == "err" or role_p[1] == 0) and d == ("err", "E_USER_NOT_FOUND"))
q("update profiles set is_active=false where id=%s", (str(P_NEW),))

# TC-30 Tum yeni testlerden sonra defter mutabakati yeniden
bad = q("""select count(*) from stock s left join (select product_id, location_id, sum(delta) d from stock_transactions group by 1,2) t
           using (product_id, location_id) where s.quantity <> coalesce(t.d,0)""")[0][0]
record("TC-30", "Veri tutarliligi", "TC-28/29 sonrasi stok = hareket defteri toplami", "uyumsuz=0", f"uyumsuz={bad}", bad == 0)

# ---------- Rapor ----------
npass = sum(r["passed"] for r in RESULTS)
json.dump(RESULTS, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "results.json"), "w"), ensure_ascii=False, indent=2)
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "results.md"), "w") as f:
    f.write(f"# Veritabani Test Sonuclari\n\nToplam: {len(RESULTS)}, Basarili: {npass}, Basarisiz: {len(RESULTS)-npass}\n\n")
    f.write("| ID | Senaryo | Test | Beklenen | Gerceklesen | Sonuc |\n|---|---|---|---|---|---|\n")
    for r in RESULTS:
        f.write(f"| {r['id']} | {r['scenario']} | {r['name']} | {r['expected']} | {r['actual']} | {'GECTI' if r['passed'] else 'KALDI'} |\n")
print(f"\nOZET: {npass}/{len(RESULTS)} gecti")
sys.exit(0 if npass == len(RESULTS) else 1)
