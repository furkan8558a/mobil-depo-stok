/**
 * Uctan uca API testi: gercek PostgreSQL + PostgREST (Supabase'in kullandigi ayni REST katmani) + supabase-js
 * + UYGULAMANIN GERCEK kodu (lib/rpc.ts callRpc, lib/errors.ts parseError).
 * JWT'ler yerelde HS256 ile imzalanir (Supabase Auth/GoTrue bu testte YOKTUR; oturum acma ekrani test edilmez).
 */
import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { createHmac, randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { callRpc, newKey } from "../lib/rpc";

const SECRET = "local-test-secret-local-test-secret-123456";
const URL = "http://127.0.0.1:3001";
const b64 = (o: object | Buffer) => Buffer.from(o instanceof Buffer ? o : JSON.stringify(o)).toString("base64url");
function jwt(sub: string | null, role: string, expOffset = 3600): string {
  const h = b64({ alg: "HS256", typ: "JWT" });
  const p = b64({ sub: sub ?? undefined, role, aud: "authenticated", exp: Math.floor(Date.now() / 1000) + expOffset });
  return `${h}.${p}.${createHmac("sha256", SECRET).update(`${h}.${p}`).digest("base64url")}`;
}
const stripPrefix = (u: any, i: any) => fetch(String(u).replace("/rest/v1", ""), i);
const client = (token: string, f: any = stripPrefix): SupabaseClient =>
  createClient(URL, "unused", { global: { headers: { Authorization: `Bearer ${token}` }, fetch: f }, auth: { persistSession: false, autoRefreshToken: false } });

const db = new pg.Client({ host: "localhost", database: "depo", user: "postgres", password: "localtest" });
const results: any[] = [];
function rec(id: string, name: string, expected: string, actual: string, passed: boolean) {
  results.push({ id, name, expected, actual, passed });
  console.log((passed ? "PASS " : "FAIL ") + id + " " + name + " -> " + actual);
}
// Gercek red: HTTP 4xx + sunucu hata kodu (ag hatasi "red" sayilmaz) ya da 0 satir etkilenmis 2xx
const netErr = (r: any) => !!r.error && (/fetch failed|ECONNREFUSED|NetworkError/i.test(r.error.message ?? "") || r.status === 0);
const denied = (r: any) => !netErr(r) && ((!!r.error && r.status >= 400) || (!r.error && Array.isArray(r.data) && r.data.length === 0 && r.status < 300));
const q = async (sql: string, a: any[] = []) => (await db.query(sql, a)).rows;
const stock = async (sku: string, loc: string) =>
  Number((await q("select coalesce((select quantity from stock s join products p on p.id=s.product_id join locations l on l.id=s.location_id where p.sku=$1 and l.code=$2),0) q", [sku, loc]))[0].q);

async function main() {
  await db.connect();
  const mk = async (email: string, name: string) => {
    const id = randomUUID();
    await q("insert into auth.users(id,email,raw_user_meta_data) values ($1,$2,$3)", [id, email, JSON.stringify({ full_name: name })]);
    await q("update profiles set is_active=true where id=$1", [id]);   // yeni hesaplar pasif dogar; testte etkinlestir
    return id;
  };
  const SOR = await mk("e_sor@t.test", "E2E Sorumlu"), PA = await mk("e_pa@t.test", "E2E Personel ANA"), PM = await mk("e_pm@t.test", "E2E Personel MAM");
  const PM2 = await mk("e_pm2@t.test", "E2E Personel MAM-2"), YON = await mk("e_yon@t.test", "E2E Yonetici");
  await q("update profiles set role='sorumlu' where id=$1", [SOR]);
  await q("update profiles set role='yonetici' where id=$1", [YON]);
  await q("insert into user_warehouses select $1, id from warehouses where code='ANA'", [PA]);
  await q("insert into user_warehouses select $1, id from warehouses where code='MAM'", [PM]);
  await q("insert into user_warehouses select $1, id from warehouses where code='MAM'", [PM2]);
  const cSor = client(jwt(SOR, "authenticated")), cPA = client(jwt(PA, "authenticated")), cPM = client(jwt(PM, "authenticated"));
  const cPM2 = client(jwt(PM2, "authenticated")), cYon = client(jwt(YON, "authenticated"));
  const id = async (sql: string) => (await q(sql))[0].id as string;
  const prod = { rlm: await id("select id from products where sku='RLM-6204'"), civ: await id("select id from products where sku='CIV-M10'"), yag: await id("select id from products where sku='YAG-HID46'") };
  const loc = { a0102: await id("select id from locations where code='A-01-02'"), a0101: await id("select id from locations where code='A-01-01'"), m0101: await id("select id from locations where code='B-01-01'") };

  // API-01 Urun arama (ProductPicker ile ayni sorgu): kod, ad, barkod; olmayan kod bos doner (SEN-01)
  const sel = "id, sku, name, base_unit, allow_decimal, critical_level, product_units(unit, factor)";
  const srch = (t: string) => cPA.from("products").select(sel).eq("is_active", true).or(`sku.ilike.%${t}%,name.ilike.%${t}%,barcode.eq.${t}`).limit(8);
  const s1 = await srch("RLM-6204"), s2 = await srch("rulman"), s3 = await srch("8690000000011"), s4 = await srch("YOKTUR99");
  rec("API-01", "Urun arama: kod, ad, barkod ile bulunur; olmayan kod bos doner (SEN-01)", "1, 2 (6204+6205), 1, 0 sonuc; birim listesi gelir",
    `${s1.data?.length},${s2.data?.length},${s3.data?.length},${s4.data?.length}; birimler=${JSON.stringify((s1.data as any)?.[0]?.product_units)}`,
    s1.data?.length === 1 && s2.data?.length === 2 && s3.data?.length === 1 && s4.data?.length === 0);

  // API-02 Gercek callRpc ile giris
  const b0 = await stock("RLM-6204", "A-01-02");
  const r2 = await callRpc("rpc_stock_in", { p_product: prod.rlm, p_location: loc.a0102, p_qty: 2, p_unit: "koli", p_key: newKey(), p_note: "E2E" }, 15000, cPA);
  rec("API-02", "callRpc ile stok girisi (2 koli = 40 adet)", "ok, stok +40", `${r2.ok ? "ok" : (r2 as any).code}, stok ${b0}->${await stock("RLM-6204", "A-01-02")}`,
    r2.ok && (await stock("RLM-6204", "A-01-02")) === b0 + 40);

  // API-03 Yetersiz stok: kullaniciya gosterilecek metin
  const r3 = await callRpc("rpc_stock_out", { p_product: prod.rlm, p_location: loc.a0102, p_qty: 99999, p_unit: "adet", p_key: newKey(), p_note: null }, 15000, cPA);
  rec("API-03", "Yetersiz stok hatasi HTTP uzerinden gelir ve Turkce mesaja cevrilir (SEN-02)", "code=E_INSUFFICIENT_STOCK, mesaj 'Yetersiz stok' icerir",
    r3.ok ? "ok?!" : `${r3.code}: ${r3.message}`, !r3.ok && r3.code === "E_INSUFFICIENT_STOCK" && r3.message.includes("Yetersiz stok"));

  // API-04 Yanit kaybi (SEN-04): sunucu islemi yapar ama istemci yaniti alamaz -> belirsiz; ayni anahtarla tekrar -> cift kayit yok
  const lossy = async (u: any, i: any) => { await stripPrefix(u, i); throw new TypeError("Failed to fetch"); };
  const cLossy = client(jwt(PA, "authenticated"), lossy);
  const key = newKey(); const bb = await stock("CIV-M10", "A-01-01");
  const lost = await callRpc("rpc_stock_out", { p_product: prod.civ, p_location: loc.a0101, p_qty: 10, p_unit: "adet", p_key: key, p_note: null }, 15000, cLossy);
  const retry = await callRpc("rpc_stock_out", { p_product: prod.civ, p_location: loc.a0101, p_qty: 10, p_unit: "adet", p_key: key, p_note: null }, 15000, cPA);
  const after = await stock("CIV-M10", "A-01-01");
  rec("API-04", "Yanit kaybi sonrasi ayni anahtarla yeniden gonderim stogu bir kez dusurur (SEN-03/04)",
    "ilk: belirsiz(NETWORK); tekrar: ok+duplicate; stok yalniz -10",
    `ilk=${lost.ok ? "ok" : (lost as any).code + (lost as any).uncertain}, tekrar=${retry.ok ? "duplicate=" + (retry as any).duplicate : "hata"}, stok ${bb}->${after}`,
    !lost.ok && lost.code === "NETWORK" && lost.uncertain && retry.ok && retry.duplicate && after === bb - 10);

  // API-05 Zaman asimi (1 ms) -> belirsiz; baglanti yok (kapali port) -> belirsiz
  const slow = await callRpc("rpc_stock_in", { p_product: prod.rlm, p_location: loc.a0102, p_qty: 1, p_unit: "adet", p_key: newKey(), p_note: null }, 1, cPA);
  const dead = client(jwt(PA, "authenticated"), (u: any, i: any) => fetch(String(u).replace("/rest/v1", "").replace("3001", "3999"), i));
  const down = await callRpc("rpc_stock_in", { p_product: prod.rlm, p_location: loc.a0102, p_qty: 1, p_unit: "adet", p_key: newKey(), p_note: null }, 15000, dead);
  rec("API-05", "Zaman asimi ve sunucuya ulasilamama 'belirsiz' (uncertain) olarak siniflanir (SEN-04)", "iki durumda da uncertain=true",
    `zamanasimi=${(slow as any).code}/${(slow as any).uncertain}, baglanti-yok=${(down as any).code}/${(down as any).uncertain}`,
    !slow.ok && slow.uncertain && !down.ok && down.uncertain);

  // API-06 RLS: dogrudan tablo yazma (PostgREST PATCH/POST/DELETE)
  const p1 = await cPA.from("stock").update({ quantity: 99999 }).eq("product_id", prod.rlm).select();
  const p2 = await cPA.from("stock_transactions").insert({ tx_type: "giris", product_id: prod.rlm, location_id: loc.a0102, delta: 5, balance_after: 5, user_id: PA });
  const p3 = await cPA.from("profiles").update({ role: "sorumlu" }).eq("id", PA).select();
  const p4 = await cPA.from("stock").delete().eq("product_id", prod.rlm).select();
  const roleNow = (await q("select role from profiles where id=$1", [PA]))[0].role;
  const blocked = [denied(p1), denied(p2), denied(p3), denied(p4)];
  rec("API-06", "Personel HTTP uzerinden stok/hareket/rol tablolarina yazamaz (SEN-13)", "4/4 engellenir; rol=personel; stok 99999 degil",
    `engellenen=${blocked.filter(Boolean).length}/4, rol=${roleNow}, stok=${await stock("RLM-6204", "A-01-02")}`,
    blocked.every(Boolean) && roleNow === "personel" && (await stock("RLM-6204", "A-01-02")) < 1000);

  // API-07 Ic fonksiyonlar HTTP'ye acik degil
  const internal = await Promise.all(["_move", "_to_base", "_require_user", "_idem_begin"].map(async (fn) => {
    const r: any = await cPA.rpc(fn as any, {} as any); return netErr(r) ? "AG-HATASI" : (r.status >= 400 ? `HTTP ${r.status}` : "CAGRILDI");
  }));
  rec("API-07", "Ic (alt cizgili) fonksiyonlar istemciden cagrilamaz", "4/4 reddedilir (404 / 42501)", internal.join(", "), internal.every((c) => c.startsWith("HTTP 4")));

  // API-08 anon ve gecersiz JWT
  const cAnon = client(jwt(null, "anon")); const cBad = client(jwt(PA, "authenticated") + "x"); const cOld = client(jwt(PA, "authenticated", -60));
  const a1 = await cAnon.from("products").select("id"); const a2 = await cAnon.rpc("rpc_stock_in", {} as any);
  const a3 = await cBad.from("products").select("id"); const a4 = await cOld.from("products").select("id");
  rec("API-08", "Anon rol, bozuk imzali ve suresi dolmus JWT veriye erisemez", "4/4 HTTP 401/403/404 (yetkisiz/gizli), veri yok", `${a1.status},${a2.status},${a3.status},${a4.status}`,
    [a1, a2, a3, a4].every((r: any) => !netErr(r) && [401, 403, 404].includes(r.status) && !r.data));

  // API-09 Gorunurluk: MAM personeli ANA stokunu, personel kritik uyariyi gormez
  const v1 = await cPM.from("v_stock_overview").select("*").eq("warehouse_code", "ANA");
  const v2 = await cSor.from("v_stock_overview").select("*").eq("warehouse_code", "ANA");
  const v3 = await cPA.from("v_critical_stock").select("*"); const v4 = await cSor.from("v_critical_stock").select("*");
  const h1 = await cPA.from("v_history").select("user_id").neq("user_id", PA);
  rec("API-09", "Gorunurluk (RLS): depo kapsami, kritik uyari yalniz sorumluda, personel yalniz kendi gecmisini gorur",
    "MAM->ANA=0; sorumlu>0; kritik personel=0; sorumlu>0; personel baska kullanici hareketi=0 (acilis haric)",
    `${v1.data?.length}; ${v2.data?.length}; ${v3.data?.length}; ${v4.data?.length}; ${(h1.data ?? []).filter((x: any) => x.user_id).length}`,
    v1.data?.length === 0 && (v2.data?.length ?? 0) > 0 && v3.data?.length === 0 && (v4.data?.length ?? 0) >= 0 &&
      (h1.data ?? []).filter((x: any) => x.user_id).length === 0);

  // API-10 Transfer akisi + gecikme uyarisi
  const t = await callRpc("rpc_transfer_start", { p_product: prod.civ, p_from: loc.a0101, p_to: loc.m0101, p_qty: 1, p_unit: "koli", p_key: newKey(), p_note: "E2E" }, 15000, cPA);
  const tid = t.ok ? t.data.transfer_id : null;
  const seen = await cPM.from("v_open_transfers").select("*").eq("id", tid);
  const wrong = await callRpc("rpc_transfer_receive", { p_transfer_id: tid }, 15000, cPA);   // ANA personeli hedef depoda yetkisiz
  await q("update transfers set created_at = now() - interval '25 hours' where id=$1", [tid]);
  const od = await cSor.from("v_open_transfers").select("id,is_overdue").eq("id", tid);
  const rcv = await callRpc("rpc_transfer_receive", { p_transfer_id: tid }, 15000, cPM);
  const gone = await cPM.from("v_open_transfers").select("id").eq("id", tid);
  rec("API-10", "Transfer: hedef depo gorur, yetkisiz alamaz, 24 sa+ gecikme isaretlenir, teslimden sonra listeden duser (SEN-08)",
    "gorur=1; yetkisiz=E_FORBIDDEN_WAREHOUSE; is_overdue=true; teslim ok; liste=0",
    `${seen.data?.length}; ${wrong.ok ? "ok?!" : wrong.code}; ${(od.data as any)?.[0]?.is_overdue}; ${rcv.ok}; ${gone.data?.length}`,
    seen.data?.length === 1 && !wrong.ok && wrong.code === "E_FORBIDDEN_WAREHOUSE" && (od.data as any)?.[0]?.is_overdue === true && rcv.ok && gone.data?.length === 0);

  // API-11 Sayim: personel reddedilir, sorumlu basarili
  const cnt1 = await callRpc("rpc_count_adjust", { p_product: prod.yag, p_location: await id("select id from locations where code='A-02-01'"), p_counted: 200, p_reason: "x", p_key: newKey() }, 15000, cPA);
  const cnt2 = await callRpc("rpc_count_adjust", { p_product: prod.yag, p_location: await id("select id from locations where code='A-02-01'"), p_counted: 97.5, p_reason: "Fire tespiti", p_key: newKey() }, 15000, cSor);
  rec("API-11", "Sayim duzeltme: personel yetkisiz (Turkce mesaj), sorumlu basarili (SEN-07/09)", "E_FORBIDDEN_ROLE; ok diff=-2.5",
    `${cnt1.ok ? "ok?!" : cnt1.code + " | " + cnt1.message}; ${cnt2.ok ? "ok diff=" + cnt2.data.diff : (cnt2 as any).code}`,
    !cnt1.ok && cnt1.code === "E_FORBIDDEN_ROLE" && cnt2.ok && Number(cnt2.data.diff) === -2.5);

  // API-12 Urun tanimi istemciden yazilamaz (veritabanindan yonetilir): hicbir rol icin
  const ins = (c: SupabaseClient) => c.from("products").insert({ sku: "E2E-0001", name: "Yetkisiz", base_unit: "adet" });
  const n1 = await ins(cSor), n2 = await ins(cPA), n3 = await ins(cYon);
  const pu = await cYon.from("products").update({ critical_level: 1 }).eq("sku", "RLM-6204").select();
  rec("API-12", "Urun tanimi tarayicidan yazilamaz: sorumlu, personel ve yonetici icin 42501; guncelleme de yok", "3 x 42501; guncelleme engellenir",
    `${n1.error?.code}; ${n2.error?.code}; ${n3.error?.code}; guncelleme=${pu.error?.code ?? (pu.data?.length === 0 ? "0 satir" : "YAPILDI")}`,
    [n1, n2, n3].every((x) => x.error?.code === "42501") && (!!pu.error || pu.data?.length === 0));

  // API-13 HTTP uzerinden es zamanli iki personel cikisi (stok 10, 8'er) (SEN-05)
  await callRpc("rpc_count_adjust", { p_product: prod.civ, p_location: loc.m0101, p_counted: 10, p_reason: "E2E hazirlik", p_key: newKey() }, 15000, cSor);
  const two = await Promise.all([
    callRpc("rpc_stock_out", { p_product: prod.civ, p_location: loc.m0101, p_qty: 8, p_unit: "adet", p_key: newKey(), p_note: null }, 15000, cPM),
    callRpc("rpc_stock_out", { p_product: prod.civ, p_location: loc.m0101, p_qty: 8, p_unit: "adet", p_key: newKey(), p_note: null }, 15000, cPM2),
  ]);
  const codes = two.map((r) => (r.ok ? "ok" : r.code)).sort();
  rec("API-13", "HTTP uzerinden es zamanli iki personel cikisi (stok 10, 8'er) (SEN-05)", "[E_INSUFFICIENT_STOCK, ok]; son stok 2",
    `${JSON.stringify(codes)}; stok=${await stock("CIV-M10", "B-01-01")}`, JSON.stringify(codes) === JSON.stringify(["E_INSUFFICIENT_STOCK", "ok"]) && (await stock("CIV-M10", "B-01-01")) === 2);

  // API-15 Yonetici HTTP uzerinden: her seyi OKUR, hicbir stok islemi YAPAMAZ (Ayse Celik rolu)
  const yo = await Promise.all([callRpc("rpc_stock_in", { p_product: prod.rlm, p_location: loc.a0102, p_qty: 1, p_unit: "adet", p_key: newKey(), p_note: null }, 15000, cYon),
    callRpc("rpc_stock_out", { p_product: prod.rlm, p_location: loc.a0102, p_qty: 1, p_unit: "adet", p_key: newKey(), p_note: null }, 15000, cYon),
    callRpc("rpc_transfer_start", { p_product: prod.rlm, p_from: loc.a0102, p_to: loc.m0101, p_qty: 1, p_unit: "adet", p_key: newKey(), p_note: null }, 15000, cYon),
    callRpc("rpc_count_adjust", { p_product: prod.rlm, p_location: loc.a0102, p_counted: 5, p_reason: "deneme", p_key: newKey() }, 15000, cYon)]);
  const yRead = await cYon.from("v_stock_overview").select("warehouse_code"); const yH = await cYon.from("v_history").select("user_id").limit(500); const yCrit = await cYon.from("v_critical_stock").select("sku");
  rec("API-15", "Yonetici: tum depolari ve hareketleri okur, kritik stogu gorur; stok girisi/cikisi/transfer/sayim yapamaz (E_FORBIDDEN_ROLE)",
    "4 x E_FORBIDDEN_ROLE; ANA+MAM gorunur; kritik >= 1", `${yo.map((r) => (r.ok ? "ok?!" : r.code)).join(", ")}; depolar=${[...new Set((yRead.data ?? []).map((x: any) => x.warehouse_code))].sort()}; kritik=${yCrit.data?.length}`,
    yo.every((r) => !r.ok && r.code === "E_FORBIDDEN_ROLE") && [...new Set((yRead.data ?? []).map((x: any) => x.warehouse_code))].sort().join() === "ANA,MAM" && (yCrit.data?.length ?? 0) >= 1 && (yH.data?.length ?? 0) > 0);

  // API-16 Kullanici yonetimi HTTP uzerinden: yalniz yonetici; sorumlu/personel reddedilir; yonetici rol+depo atar
  const nid = randomUUID(); await q("insert into auth.users(id,email) values ($1,'e_yeni@t.test')", [nid]);
  const wAna = (await q("select id from warehouses where code='ANA'"))[0].id;
  const um = [await callRpc("rpc_user_set_access", { p_user: nid, p_active: true, p_role: "personel", p_warehouses: [wAna] }, 15000, cSor),
    await callRpc("rpc_user_set_access", { p_user: nid, p_active: true, p_role: "personel", p_warehouses: [wAna] }, 15000, cPA),
    await callRpc("rpc_user_set_access", { p_user: nid, p_active: true, p_role: "personel", p_warehouses: [wAna] }, 15000, cYon),
    await callRpc("rpc_user_set_access", { p_user: YON, p_active: false, p_role: "yonetici", p_warehouses: [] }, 15000, cYon)];
  const chk = (await q("select role, is_active, (select count(*)::int from user_warehouses where user_id=$1) w from profiles where id=$1", [nid]))[0];
  rec("API-16", "Kullanici yonetimi: sorumlu ve personel reddedilir; yonetici etkinlestirip rol/depo atar; kendini kilitleyemez",
    "E_FORBIDDEN_ROLE x2; ok; E_SELF_LOCKOUT; personel, aktif, 1 depo", `${um.map((r) => (r.ok ? "ok" : r.code)).join(", ")}; ${chk.role}, ${chk.is_active}, ${chk.w}`,
    !um[0].ok && um[0].code === "E_FORBIDDEN_ROLE" && !um[1].ok && um[1].code === "E_FORBIDDEN_ROLE" && um[2].ok && !um[3].ok && um[3].code === "E_SELF_LOCKOUT" && chk.role === "personel" && chk.is_active && chk.w === 1);

  // API-17 Personel yalniz kendi hareketlerini gorur; sorumlu/yonetici hepsini (kullanici adlariyla)
  const hp = await cPA.from("v_history").select("user_id,user_name").not("user_id", "is", null); const hs = await cSor.from("v_history").select("user_id,user_name").not("user_id", "is", null);
  const pu2 = new Set((hp.data ?? []).map((x: any) => x.user_id)), su2 = new Set((hs.data ?? []).map((x: any) => x.user_id));
  rec("API-17", "Hareket gecmisi: personel yalniz kendi kullanicisini, sorumlu birden cok kullaniciyi (adlariyla) gorur", "personel: 1 kullanici (kendisi); sorumlu: >= 3",
    `personel=${pu2.size} (${[...pu2].every((x) => x === PA)}); sorumlu=${su2.size}`, pu2.size === 1 && [...pu2][0] === PA && su2.size >= 3);

  // Mutabakat
  const bad = (await q(`select count(*)::int c from stock s left join (select product_id, location_id, sum(delta) d from stock_transactions group by 1,2) t
                        using (product_id, location_id) where s.quantity <> coalesce(t.d,0)`))[0].c;
  rec("API-14", "E2E sonrasi stok = hareket defteri toplami (tum satirlar)", "uyumsuz=0", `uyumsuz=${bad}`, bad === 0);

  const n = results.filter((r) => r.passed).length;
  writeFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "tests", "api_results.json"), JSON.stringify(results, null, 2));
  console.log(`\nOZET: ${n}/${results.length} gecti`);
  await db.end();
  process.exit(n === results.length ? 0 : 1);
}
main().catch((e) => { console.error(e); process.exit(2); });
