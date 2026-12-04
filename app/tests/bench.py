#!/usr/bin/env python3
"""Yerel performans olcumu (PostgREST + PostgreSQL, ayni makine). AG GECIKMESI ICERMEZ; bulut/mobil sonuclarini temsil etmez."""
import base64, hashlib, hmac, http.client, json, os, statistics, threading, time, uuid
import psycopg2
SECRET = b"local-test-secret-local-test-secret-123456"
def b64(b): return base64.urlsafe_b64encode(b).rstrip(b"=").decode()
def jwt(sub):
    h = b64(json.dumps({"alg": "HS256", "typ": "JWT"}).encode()); p = b64(json.dumps({"sub": sub, "role": "authenticated", "exp": int(time.time()) + 3600}).encode())
    return f"{h}.{p}.{b64(hmac.new(SECRET, f'{h}.{p}'.encode(), hashlib.sha256).digest())}"
db = psycopg2.connect(host="localhost", dbname="depo", user="postgres", password="localtest"); db.autocommit = True; c = db.cursor()
uid = str(uuid.uuid4()); c.execute("insert into auth.users(id,email) values (%s,'bench@t.test')", (uid,)); c.execute("update profiles set is_active=true, role='personel' where id=%s", (uid,)); c.execute("insert into user_warehouses select %s, id from warehouses where code='MAM'", (uid,))
c.execute("select id from products where sku='CIV-M10'"); pid = c.fetchone()[0]; c.execute("select id from locations where code='B-01-01'"); lid = c.fetchone()[0]
H = {"Authorization": "Bearer " + jwt(uid), "Content-Type": "application/json"}
def rpc(conn): 
    t = time.perf_counter(); conn.request("POST", "/rpc/rpc_stock_in", json.dumps({"p_product": str(pid), "p_location": str(lid), "p_qty": 1, "p_unit": "adet", "p_key": uuid.uuid4().hex, "p_note": None}), H)
    r = conn.getresponse(); r.read(); assert r.status == 200, r.status; return (time.perf_counter() - t) * 1000
def search(conn):
    t = time.perf_counter(); conn.request("GET", "/products?select=id,sku,name,base_unit,product_units(unit,factor)&or=(sku.ilike.*RLM*,name.ilike.*RLM*)&limit=8", headers=H)
    r = conn.getresponse(); r.read(); assert r.status == 200; return (time.perf_counter() - t) * 1000
def pct(a, p): a = sorted(a); return round(a[min(len(a) - 1, int(len(a) * p))], 1)
def stats(a): return {"n": len(a), "p50_ms": pct(a, .5), "p95_ms": pct(a, .95), "p99_ms": pct(a, .99), "max_ms": round(max(a), 1)}
out = {}
cn = http.client.HTTPConnection("127.0.0.1", 3001); [rpc(cn) for _ in range(20)]   # isinma
out["stok_girisi_RPC_ardisik"] = stats([rpc(cn) for _ in range(300)])
out["urun_arama_ardisik"] = stats([search(cn) for _ in range(200)])
lat = []; lk = threading.Lock(); t0 = time.perf_counter()
def w():
    k = http.client.HTTPConnection("127.0.0.1", 3001)
    for _ in range(50):
        x = rpc(k)
        with lk: lat.append(x)
ths = [threading.Thread(target=w) for _ in range(10)]; [t.start() for t in ths]; [t.join() for t in ths]; el = time.perf_counter() - t0
out["stok_girisi_RPC_10_es_zamanli_istemci"] = {**stats(lat), "toplam_sure_sn": round(el, 2), "islem_sn": round(len(lat) / el, 1)}
c.execute("select count(*) from stock s left join (select product_id,location_id,sum(delta) d from stock_transactions group by 1,2) t using (product_id,location_id) where s.quantity<>coalesce(t.d,0)")
out["olcum_sonrasi_defter_uyumsuz_satir"] = c.fetchone()[0]
json.dump(out, open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "tests", "bench_results.json"), "w"), indent=2, ensure_ascii=False)
print(json.dumps(out, indent=1, ensure_ascii=False))
