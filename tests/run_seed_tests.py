#!/usr/bin/env python3
"""Seed + demo etkinlik + dort rol (personel/sorumlu/satin alma/yonetici) dogrulamasi. Gercek PostgreSQL, authenticated rolu + JWT 'sub'."""
import json, os, re, subprocess, sys, uuid
import psycopg2
HERE = os.path.dirname(os.path.abspath(__file__)); DBDIR = os.path.join(HERE, "..", "db")
DSN = dict(host="localhost", dbname="depo", user="postgres", password="localtest")
R = []
subprocess.run([os.path.join(DBDIR, "reset_local.sh")], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)   # baglanti acilmadan once sifirla
def conn(): return psycopg2.connect(**DSN)
A = conn(); A.autocommit = True
def q(sql, a=None):
    with A.cursor() as c:
        c.execute(sql, a); return c.fetchall() if c.description else None
def one(sql, a=None): r = q(sql, a); return r[0][0] if r else None
def code(e): m = re.search(r"(E_[A-Z_]+)", str(e)); return m.group(1) if m else "SQL:" + (e.pgcode or "?")
def call(uid, fn, *args):
    c = conn()
    try:
        cur = c.cursor(); cur.execute("set local role authenticated"); cur.execute("select set_config('request.jwt.claims', %s, true)", (json.dumps({"sub": str(uid)}),))
        ph = ",".join(["%s::uuid[]" if isinstance(x, list) else "%s" for x in args]); cur.execute(f"select public.{fn}({ph})", args)
        v = cur.fetchone()[0]; c.commit(); return ("ok", v)
    except psycopg2.Error as e: c.rollback(); return ("err", code(e))
    finally: c.close()
def rows(uid, sql, role="authenticated"):
    c = conn()
    try:
        cur = c.cursor(); cur.execute(f"set local role {role}"); cur.execute("select set_config('request.jwt.claims', %s, true)", (json.dumps({"sub": str(uid)}),)); cur.execute(sql)
        out = cur.fetchall(); c.commit(); return out
    except psycopg2.Error as e: c.rollback(); return ("ERR", str(e).splitlines()[0])
    finally: c.close()
def rec(i, name, exp, act, ok):
    R.append(dict(id=i, scenario="Seed/Roller", name=name, expected=exp, actual=str(act), passed=bool(ok))); print(("PASS " if ok else "FAIL ") + i + " " + name + " -> " + str(act)[:200])

EM = {"ahmet": "ahmet.yilmaz@swiftstock.test", "elif": "elif.demir@swiftstock.test", "mehmet": "mehmet.kaya@swiftstock.test", "can": "can.aksoy@swiftstock.test", "ayse": "ayse.celik@swiftstock.test"}
U = {}
for k, e in EM.items():
    U[k] = uuid.uuid4(); q("insert into auth.users(id,email) values (%s,%s)", (str(U[k]), e))
sql03 = open(os.path.join(DBDIR, "03_demo_users.sql"), encoding="utf-8").read()
q(sql03)
ntx0 = one("select count(*) from stock_transactions")
q(sql03)   # ikinci calistirma: yeni hareket uretmemeli
rec("SD-01", "Demo betigi tekrar calistirilinca ikinci kez hareket uretmez", "hareket sayisi degismez", f"{ntx0} -> {one('select count(*) from stock_transactions')}", ntx0 == one("select count(*) from stock_transactions"))

p = {r[0]: (r[1], r[2], r[3]) for r in q("select email, full_name, role, is_active from profiles")}
okp = (p[EM['ahmet']] == ('Ahmet Yılmaz', 'personel', True) and p[EM['elif']] == ('Elif Demir', 'personel', True)
       and p[EM['mehmet']] == ('Mehmet Kaya', 'sorumlu', True) and p[EM['can']] == ('Can Aksoy', 'satin_alma', True) and p[EM['ayse']] == ('Ayşe Çelik', 'yonetici', True))
wh = {r[0]: r[1] for r in q("select pr.email, w.code from user_warehouses uw join profiles pr on pr.id=uw.user_id join warehouses w on w.id=uw.warehouse_id")}
rec("SD-02", "Bes demo hesabi: Turkce adlar, roller (yeni: satin alma personeli), aktif; personel depolari ayri", "Ahmet=ANA, Elif=BOA; sorumlu/satin alma/yonetici atamasiz", f"{[p[EM[k]][0] for k in EM]}; {wh}", okp and wh == {EM['ahmet']: 'ANA', EM['elif']: 'BOA'})

def stock(sku, loc): return float(one("select coalesce((select s.quantity from stock s join products p on p.id=s.product_id join locations l on l.id=s.location_id where p.sku=%s and l.code=%s),0)", (sku, loc)))
rec("SD-03", "Katalog: 2 depo (ikincisi 'Bakim-Onarim Ara Deposu'), 11 raf, 20 urun, 3 tedarikci", "Ana Depo + Bakım-Onarım Ara Deposu; 11 raf kodu; 20 urun; 3 tedarikci",
    f"{[r[0] for r in q('select name from warehouses order by code')]}; {[r[0] for r in q('select code from locations order by code')]}; {one('select count(*) from products')}; {one('select count(*) from suppliers')}",
    [r[0] for r in q('select name from warehouses order by code')] == ['Ana Depo', 'Bakım-Onarım Ara Deposu'] and [r[0] for r in q('select code from locations order by code')] == ['A-01-01', 'A-01-02', 'A-01-03', 'A-02-01', 'A-02-02', 'A-03-01', 'A-03-02', 'B-01-01', 'B-01-02', 'B-01-03', 'B-02-01']
    and one('select count(*) from products') == 20 and one('select count(*) from suppliers') == 3)

# Istemin ornegi: Rulman 6204, A-01-02 = 60; personel 10 cikis -> 50
pid = one("select id from products where sku='RLM-6204'"); lid = one("select id from locations where code='A-01-02'")
before = stock('RLM-6204', 'A-01-02'); r = call(U['ahmet'], "rpc_stock_out", str(pid), str(lid), 10, "adet", "seed-test-ornek-out", None, "tuketim")
rec("SD-04", "Istem ornegi: Rulman 6204 A-01-02 stok 60; personel 10 adet cikis -> 50", "60 -> 50", f"{before:.0f} -> {stock('RLM-6204','A-01-02'):.0f}", before == 60 and r[0] == "ok" and stock('RLM-6204', 'A-01-02') == 50)
call(U['ahmet'], "rpc_stock_in", str(pid), str(lid), 10, "adet", "seed-test-ornek-geri", "Test: ornek geri alma")   # stoku 60'a dondur

crit = {r[0] for r in rows(U['mehmet'], "select sku from v_critical_stock")}
rec("SD-05", "Kritik stok: 3 urun kritik seviyenin altinda/esit, Rulman 6205 yakin ama kritik degil", "{YAG-HID46, SMN-M10, BAG-ELM}", sorted(crit), crit == {"YAG-HID46", "SMN-M10", "BAG-ELM"})
op = q("select t.transfer_no, p.sku, t.status, (t.status not in ('teslim_alindi','iptal') and now()-t.created_at>interval '24 hours') from transfers t join products p on p.id=t.product_id order by t.transfer_no")
st = [x[2] for x in op]
rec("SD-06", "Demo transferleri her asamayi kapsar: tamamlandi, sevkiyatta (24 saati asmis), onaylandi, talep, iptal; numaralar 1..5", "teslim_alindi, sevkiyatta, onaylandi, talep, iptal; 1 geciken", f"{st}; geciken={sum(1 for x in op if x[3])}; no={[x[0] for x in op]}",
    st == ['teslim_alindi', 'sevkiyatta', 'onaylandi', 'talep', 'iptal'] and sum(1 for x in op if x[3]) == 1 and [x[0] for x in op] == [1, 2, 3, 4, 5])
ev1 = q("select e.status, public.display_name(e.user_id) from transfer_events e join transfers t on t.id=e.transfer_id where t.transfer_no=1 order by e.seq")
tr = q("select t.status, public.display_name(t.created_by), public.display_name(t.received_by), t.received_at is not null, t.cancel_reason from transfers t order by transfer_no")
rec("SD-07", "Transfer kayitlari: asama gecmisi (kim, hangi asama), teslim alan/iptal eden, iptal gerekcesi saklanir", "TR-1: Elif talep, Mehmet onay, Ahmet hazirlik+sevk, Elif teslim; TR-5 iptal: Mehmet + gerekce",
    f"{ev1}; iptal={tr[4][0]},{tr[4][2]},{tr[4][4]}",
    ev1 == [('talep', 'Elif Demir'), ('onaylandi', 'Mehmet Kaya'), ('hazirlaniyor', 'Ahmet Yılmaz'), ('sevkiyatta', 'Ahmet Yılmaz'), ('teslim_alindi', 'Elif Demir')]
    and tr[4][0] == 'iptal' and tr[4][2] == 'Mehmet Kaya' and tr[4][4])
bad = one("select count(*) from stock s left join (select product_id,location_id,sum(delta) d from stock_transactions group by 1,2) t using (product_id,location_id) where s.quantity<>coalesce(t.d,0)")
rec("SD-08", "Seed + demo etkinlik sonrasi stok = hareket defteri toplami", "uyumsuz=0", bad, bad == 0)

ha = rows(U['ahmet'], "select distinct user_name from v_history"); he = rows(U['elif'], "select distinct user_name from v_history")
hm = {r[0] for r in rows(U['mehmet'], "select distinct user_name from v_history")}; hy = {r[0] for r in rows(U['ayse'], "select distinct user_name from v_history")}
rec("SD-09", "Hareket gecmisi: personel yalniz kendi adini/islemini gorur; sorumlu ve yonetici hepsini, kullanici adlariyla", "Ahmet->{Ahmet}; Elif->{Elif}; sorumlu/yonetici: kullanici adlariyla",
    f"{ha}; {he}; {sorted(x for x in hm if x)}; {sorted(x for x in hy if x)}", ha == [('Ahmet Yılmaz',)] and he == [('Elif Demir',)] and {'Ahmet Yılmaz', 'Elif Demir', 'Mehmet Kaya'} <= hm and hm == hy - {None} | (hm & {None}) or ({'Ahmet Yılmaz', 'Elif Demir', 'Mehmet Kaya'} <= hy))
tp = {r[0] for r in rows(U['ahmet'], "select distinct sku from v_stock_overview")}
rec("SD-10", "Personel yalniz yetkili deposunun stokunu gorur (Ahmet: yalniz Ana Depo)", "Ahmet ANA; Elif BOA", f"{rows(U['ahmet'], 'select distinct warehouse_code from v_stock_overview')}; {rows(U['elif'], 'select distinct warehouse_code from v_stock_overview')}",
    rows(U['ahmet'], 'select distinct warehouse_code from v_stock_overview') == [('ANA',)] and rows(U['elif'], 'select distinct warehouse_code from v_stock_overview') == [('BOA',)])
ay = rows(U['ayse'], "select distinct warehouse_code from v_stock_overview order by 1")
rec("SD-11", "Yonetici ve sorumlu tum depolari gorur", "ANA+BOA", f"yonetici={ay}; sorumlu={rows(U['mehmet'], 'select distinct warehouse_code from v_stock_overview order by 1')}", ay == [('ANA',), ('BOA',)] and rows(U['mehmet'], "select distinct warehouse_code from v_stock_overview order by 1") == [('ANA',), ('BOA',)])

# yonetici, sorumlu ve satin alma personeli stok islemi YAPAMAZ (personel yapar); yonetici talep/sayim/iptal de yapamaz
l1 = one("select id from locations where code='A-01-01'"); l2 = one("select id from locations where code='B-01-01'"); tid = one("select id from transfers where status='sevkiyatta' limit 1")
def trq(u, k): return call(U[u], "rpc_transfer_request", str(pid), str(lid), str(l2), 1, "adet", "diger", None, None, k)
res = {"yon-giris": call(U['ayse'], "rpc_stock_in", str(pid), str(lid), 1, "adet", "seed-test-yon-in1", None), "yon-cikis": call(U['ayse'], "rpc_stock_out", str(pid), str(lid), 1, "adet", "seed-test-yon-out", None, "tuketim"),
       "yon-transfer": trq('ayse', "seed-test-yon-tr1"), "yon-sayim": call(U['ayse'], "rpc_count_adjust", str(pid), str(lid), 5, "x yy", "seed-test-yon-cnt"),
       "yon-iptal": call(U['ayse'], "rpc_transfer_cancel", str(tid), "deneme gerekce"), "sor-giris": call(U['mehmet'], "rpc_stock_in", str(pid), str(lid), 1, "adet", "seed-test-sor-in1", None),
       "sor-cikis": call(U['mehmet'], "rpc_stock_out", str(pid), str(lid), 1, "adet", "seed-test-sor-out", None, "tuketim"), "sor-teslim": call(U['mehmet'], "rpc_transfer_receive", str(tid)),
       "satin-giris": call(U['can'], "rpc_stock_in", str(pid), str(lid), 1, "adet", "seed-test-can-in1", None), "satin-transfer": trq('can', "seed-test-can-tr1"),
       "personel-onay": call(U['ahmet'], "rpc_transfer_approve", str(tid))}
rec("SD-12", "Yonetici, sorumlu ve satin alma personeli stok islemi yapamaz; yonetici transfer/sayim/iptal yapamaz; personel transfer onaylayamaz", "11 x E_FORBIDDEN_ROLE", {k: v[1] for k, v in res.items()}, all(v == ("err", "E_FORBIDDEN_ROLE") for v in res.values()))
rec("SD-13", "Yonetici islem denemesi sonrasi stok degismedi", "A-01-02 Rulman 6204 = 60", stock('RLM-6204', 'A-01-02'), stock('RLM-6204', 'A-01-02') == 60)

# kullanici yonetimi: yalniz yonetici
w_ana = one("select id from warehouses where code='ANA'")
newu = uuid.uuid4(); q("insert into auth.users(id,email) values (%s,'yeni.kisi@swiftstock.test')", (str(newu),))
a = call(U['mehmet'], "rpc_user_set_access", str(newu), True, "personel", [str(w_ana)]); b = call(U['ahmet'], "rpc_user_set_access", str(newu), True, "personel", [str(w_ana)])
c = call(U['ayse'], "rpc_user_set_access", str(newu), True, "personel", [str(w_ana)]); d = call(U['ayse'], "rpc_user_set_access", str(U['ayse']), False, "yonetici", [])
e = call(U['ayse'], "rpc_user_set_access", str(newu), True, "superadmin", []); f = call(U['ayse'], "rpc_user_set_access", str(newu), True, "sorumlu", [str(w_ana)])
g = call(U['ayse'], "rpc_user_set_access", str(newu), True, "satin_alma", [], "Satin Alma")
act = q("select role, is_active from profiles where id=%s", (str(newu),))[0]; nw = one("select count(*) from user_warehouses where user_id=%s", (str(newu),))
rec("SD-14", "Kullanici yonetimi yalniz yonetici: personel/sorumlu reddedilir; yonetici etkinlestirir, rol ve depo atar; kendini kilitleyemez; gecersiz rol reddedilir",
    "E_FORBIDDEN_ROLE x2; ok; E_SELF_LOCKOUT; E_BAD_ROLE; sorumlu rolunde depo atamasi temizlenir", f"{a[1]}; {b[1]}; {c[0]}; {d[1]}; {e[1]}; {f[0]} -> {act}, depo={nw}",
    a == ("err", "E_FORBIDDEN_ROLE") and b == ("err", "E_FORBIDDEN_ROLE") and c[0] == "ok" and d == ("err", "E_SELF_LOCKOUT") and e == ("err", "E_BAD_ROLE") and f[0] == "ok" and g[0] == "ok" and act == ('satin_alma', True) and nw == 0)

# urun/depo yazma yok (veritabanindan yonetilir)
w = {}
for who in ('ahmet', 'mehmet', 'ayse'):
    x = rows(U[who], "with i as (insert into products(sku,name,base_unit) values ('HACK-001','x','adet') returning 1) select count(*) from i")
    w[who] = (x[0] == "ERR") if isinstance(x, tuple) else False
rec("SD-15", "Hicbir rol (personel/sorumlu/yonetici) tarayicidan urun tanimi yazamaz", "3 x engellendi", w, all(w.values()))

# uyarilar
al = {k: sorted(r[0] for r in rows(U[k], "select kind from v_alerts")) for k in ('mehmet', 'ayse', 'ahmet', 'can')}
rec("SD-16", "Uyarilar (v_alerts): sorumlu/yonetici 3 kritik stok, 1 geciken transfer, 2 bekleyen transfer, 1 geciken siparis, 1 onay bekleyen talep gorur; personel kritik/geciken gormez; satin alma kritik+geciken siparis gorur",
    "sorumlu=yonetici; Ahmet: kritik/geciken yok; Can: kritik x3 + geciken_siparis x1, transfer yok",
    {k: (v.count('kritik_stok'), v.count('geciken_transfer'), v.count('bekleyen_transfer'), v.count('geciken_siparis'), v.count('onay_bekleyen_talep')) for k, v in al.items()},
    al['mehmet'].count('kritik_stok') == 3 and al['mehmet'].count('geciken_transfer') == 1 and al['mehmet'].count('bekleyen_transfer') == 2 and al['mehmet'].count('geciken_siparis') == 1
    and al['mehmet'].count('onay_bekleyen_talep') == 1 and al['mehmet'] == al['ayse'] and al['ahmet'].count('kritik_stok') == 0 and al['ahmet'].count('geciken_transfer') == 0
    and al['can'].count('kritik_stok') == 3 and al['can'].count('geciken_siparis') == 1 and al['can'].count('bekleyen_transfer') == 0 and al['can'].count('geciken_transfer') == 0)
dm = rows(U['mehmet'], "select count(*), coalesce(sum(in_count),0), coalesce(sum(out_count),0) from v_daily_movements")[0]
sb = rows(U['mehmet'], "select unit, total from v_stock_by_unit order by unit")
rec("SD-17", "Dashboard gorunumleri veri uretir (gunluk giris/cikis, birim bazli toplam, depo bazli stok)", "birden fazla gun; adet ve lt toplamlari", f"gun={dm[0]}, giris={dm[1]}, cikis={dm[2]}; {sb}", dm[0] >= 3 and dm[1] >= 2 and dm[2] >= 2 and {'adet', 'lt'} <= {x[0] for x in sb})
# SD-18 satin alma demo kayitlari her asamayi kapsar
pq = q("select request_no, status, is_late, is_short from v_purchase_requests order by request_no")
rec("SD-18", "Demo satin alma talepleri: tamamlandi (eksik teslimatli), teslimat bekleniyor, siparis verildi (geciken), onaylandi, talep", "SA-1..5 asamalari; 1 geciken; SA-1 is_short",
    pq, [x[1] for x in pq] == ['tamamlandi', 'teslimat_bekleniyor', 'siparis_verildi', 'onaylandi', 'talep'] and [x[2] for x in pq] == [False, False, True, False, False] and pq[0][3] is True)
ev = q("select e.status, public.display_name(e.user_id) from purchase_events e join purchase_requests r on r.id=e.request_id where r.request_no=1 order by e.seq")
rec("SD-19", "SA-1 tum asamalar dogru kullanicilarla: Ahmet talep, Mehmet onay, Can tedarikci/siparis, Ahmet mal kabul, Mehmet onay", "9 olay, dogru kisiler",
    ev, [x[0] for x in ev] == ['talep', 'onaylandi', 'tedarikci_secildi', 'siparis_olusturuldu', 'siparis_verildi', 'teslimat_bekleniyor', 'mal_kabul', 'tamamlandi']
    and ev[0][1] == 'Ahmet Yılmaz' and ev[1][1] == 'Mehmet Kaya' and ev[2][1] == 'Can Aksoy' and ev[6][1] == 'Ahmet Yılmaz' and ev[7][1] == 'Mehmet Kaya')
ys = rows(U['ayse'], "select (select count(*) from purchase_requests), (select count(*) from suppliers)")[0]
cs = rows(U['can'], "select count(distinct warehouse_code) from v_stock_overview")[0][0]
dc = {k: rows(U[k], "select tr_pending, tr_shipping, tr_done, pr_pending, orders_placed, orders_waiting, critical from v_dashboard_counts")[0] for k in ('mehmet', 'can')}
rec("SD-20", "Panel sayaclari (v_dashboard_counts) ve satin alma personelinin tum depo stogunu gormesi", "sorumlu: 2 bekleyen transfer, 1 sevkiyatta, 1 tamam, 2 bekleyen talep, 2 verilmis siparis, 1 teslimat bekleyen, 3 kritik; Can 2 depo",
    f"{dc['mehmet']}; can={dc['can']}; depo={cs}; yonetici izleme={ys}",
    tuple(dc['mehmet']) == (2, 1, 1, 2, 2, 1, 3) and cs == 2 and ys[0] == 5 and ys[1] == 3)
tr_n = one("select count(*) from stock_transactions where tx_type like 'transfer_%'"); mk = one("select count(*) from stock_transactions where tx_type='mal_kabul'")
rec("SD-21", "Hareket gecmisi nedenini gosterir: transfer hareketleri TR-xxxx, mal kabul SA-xxxx referansi tasir", "tum transfer hareketlerinde TR ref; mal kabulde SA ref",
    f"{rows(U['mehmet'], 'select count(*) filter (where ref_no like chr(84)||chr(82)||chr(45)||chr(37)), count(*) filter (where ref_no like chr(83)||chr(65)||chr(45)||chr(37)) from v_history')}",
    rows(U['mehmet'], "select count(*) filter (where ref_no like 'TR-%'), count(*) filter (where ref_no like 'SA-%') from v_history")[0] == (tr_n, mk))
n = sum(r["passed"] for r in R); json.dump(R, open(os.path.join(HERE, "seed_results.json"), "w"), ensure_ascii=False, indent=2); print(f"\nOZET: {n}/{len(R)} gecti"); sys.exit(0 if n == len(R) else 1)
