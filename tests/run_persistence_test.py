#!/usr/bin/env python3
"""Kalicilik testi (istem Test #20): veri yazildiktan sonra PostgreSQL sunucusu YENIDEN BASLATILIR; veri korunmali."""
import hashlib, json, os, subprocess, sys, time, uuid
import psycopg2
HERE = os.path.dirname(os.path.abspath(__file__)); DB = os.path.join(HERE, "..", "db")
subprocess.run([os.path.join(DB, "reset_local.sh")], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
DSN = dict(host="localhost", dbname="depo", user="postgres", password="localtest")
def conn(): return psycopg2.connect(**DSN)
def snap():
    c = conn(); cur = c.cursor()
    cur.execute("select coalesce(string_agg(product_id::text||location_id::text||quantity::text, ',' order by product_id, location_id),'') from stock"); a = cur.fetchone()[0]
    cur.execute("select count(*), coalesce(sum(delta),0) from stock_transactions"); b = cur.fetchone()
    cur.execute("select count(*) from transfers"); t = cur.fetchone()[0]; cur.execute("select count(*) from profiles"); p = cur.fetchone()[0]; c.close()
    return hashlib.sha256(a.encode()).hexdigest()[:16], int(b[0]), float(b[1]), t, p
c = conn(); c.autocommit = True; cur = c.cursor()
for e in ("ahmet.yilmaz", "elif.demir", "mehmet.kaya", "can.aksoy", "ayse.celik"): cur.execute("insert into auth.users(id,email) values (%s,%s)", (str(uuid.uuid4()), e + "@swiftstock.test"))
cur.execute(open(os.path.join(DB, "03_demo_users.sql"), encoding="utf-8").read()); c.close()
before = snap()
subprocess.run(["service", "postgresql", "restart"], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(30):
    try: conn().close(); break
    except Exception: time.sleep(1)
after = snap()
ok = before == after and before[1] > 10
res = [dict(id="PT-01", scenario="Kalicilik", name="PostgreSQL sunucusu yeniden baslatildiktan sonra stok, hareket, transfer ve kullanici verisi korunur", expected="oncesi = sonrasi (stok ozeti, hareket sayisi/toplami, transfer, profil)",
            actual=f"oncesi={before}; sonrasi={after}", passed=ok)]
json.dump(res, open(os.path.join(HERE, "persistence_results.json"), "w"), ensure_ascii=False, indent=2)
print(("PASS " if ok else "FAIL ") + res[0]["name"] + " -> " + res[0]["actual"]); sys.exit(0 if ok else 1)
