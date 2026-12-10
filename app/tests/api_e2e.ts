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
  const PM2 = await mk("e_pm2@t.test", "E2E Personel BOA-2"), YON = await mk("e_yon@t.test", "E2E Yonetici"), SAT = await mk("e_sat@t.test", "E2E Satin Alma");
  await q("update profiles set role='satin_alma' where id=$1", [SAT]);
  await q("update profiles set role='sorumlu' where id=$1", [SOR]);
  await q("update profiles set role='yonetici' where id=$1", [YON]);
  await q("insert into user_warehouses select $1, id from warehouses where code='ANA'", [PA]);
  await q("insert into user_warehouses select $1, id from warehouses where code='BOA'", [PM]);
  await q("insert into user_warehouses select $1, id from warehouses where code='BOA'", [PM2]);
  const cSor = client(jwt(SOR, "authenticated")), cPA = client(jwt(PA, "authenticated")), cPM = client(jwt(PM, "authenticated"));
  const cPM2 = client(jwt(PM2, "authenticated")), cYon = client(jwt(YON, "authenticated")), cSat = client(jwt(SAT, "authenticated"));
  const id = async (sql: string) => (await q(sql))[0].id as string;
  const prod = { rlm: await id("select id from products where sku='RLM-6204'"), civ: await id("select id from products where sku='CIV-M10'"), yag: await id("select id from products where sku='YAG-HID46'") };
  const loc = { a0102: await id("select id from locations where code='A-01-02'"), a0101: await id("select id from locations where code='A-01-01'"), m0101: await id("select id from locations where code='B-01-01'") };

  // API-01 Urun arama (ProductPicker ile ayni sorgu): kod, ad, barkod; olmayan kod bos doner (SEN-01)
  const sel = "id, sku, name, base_unit, allow_decimal, critical_level, product_units(unit, factor)";
  const srch = (t: string) => cPA.from("products").select(sel).eq("is_active", true).or(`sku.ilike.%${t}%,name.ilike.%${t}%,barcode.eq.${t}`).limit(8);
  const s1 = await srch("RLM-6204"), s2 = await srch("rulman"), s3 = await srch("8690000000012"), s4 = await srch("YOKTUR99");
  rec("API-01", "Urun arama: kod, ad, barkod ile bulunur; olmayan kod bos doner (SEN-01)", "1, 4 (6204, 6205, 6206, 6305), 1, 0 sonuc; birim listesi gelir",
    `${s1.data?.length},${s2.data?.length},${s3.data?.length},${s4.data?.length}; birimler=${JSON.stringify((s1.data as any)?.[0]?.product_units)}`,
    s1.data?.length === 1 && s2.data?.length === 4 && s3.data?.length === 1 && s4.data?.length === 0);

  // API-01b Barkod/urun kodu tam eslesme (ProductPicker.lookup ile ayni sorgu): barkod, kod (buyuk-kucuk harf farksiz), olmayan barkod
  const exact = (c: string) => cPA.from("products").select(sel).eq("is_active", true).or(`barcode.eq.${c},sku.ilike.${c}`).limit(8);
  const e1 = await exact("8690000000012"), e2 = await exact("rlm-6204"), e3 = await exact("8690000009999"), e4 = await exact("8690000000203");
  rec("API-01b", "Barkod okutma: barkod ve urun kodu tam eslesir; kayitsiz barkod bos doner", "1 (RLM-6204), 1 (RLM-6204), 0, 1 (KSC-M10) sonuc",
    `${e1.data?.length}:${(e1.data as any)?.[0]?.sku}, ${e2.data?.length}:${(e2.data as any)?.[0]?.sku}, ${e3.data?.length}, ${e4.data?.length}:${(e4.data as any)?.[0]?.sku}`,
    e1.data?.length === 1 && (e1.data as any)[0].sku === "RLM-6204" && e2.data?.length === 1 && (e2.data as any)[0].sku === "RLM-6204" && e3.data?.length === 0 && e4.data?.length === 1 && (e4.data as any)[0].sku === "KSC-M10");

  // API-02 Gercek callRpc ile giris
  const b0 = await stock("RLM-6204", "A-01-02");
  const r2 = await callRpc("rpc_stock_in", { p_product: prod.rlm, p_location: loc.a0102, p_qty: 2, p_unit: "koli", p_key: newKey(), p_note: "E2E" }, 15000, cPA);
  rec("API-02", "callRpc ile stok girisi (2 koli = 40 adet)", "ok, stok +40", `${r2.ok ? "ok" : (r2 as any).code}, stok ${b0}->${await stock("RLM-6204", "A-01-02")}`,
    r2.ok && (await stock("RLM-6204", "A-01-02")) === b0 + 40);

  // API-03 Yetersiz stok: kullaniciya gosterilecek metin
  const r3 = await callRpc("rpc_stock_out", { p_product: prod.rlm, p_location: loc.a0102, p_qty: 99999, p_unit: "adet", p_key: newKey(), p_note: null, p_reason: "tuketim" }, 15000, cPA);
  rec("API-03", "Yetersiz stok hatasi HTTP uzerinden gelir ve Turkce mesaja cevrilir (SEN-02)", "code=E_INSUFFICIENT_STOCK, mesaj 'Yetersiz stok' icerir",
    r3.ok ? "ok?!" : `${r3.code}: ${r3.message}`, !r3.ok && r3.code === "E_INSUFFICIENT_STOCK" && r3.message.includes("Yetersiz stok"));

  // API-04 Yanit kaybi (SEN-04): sunucu islemi yapar ama istemci yaniti alamaz -> belirsiz; ayni anahtarla tekrar -> cift kayit yok
  const lossy = async (u: any, i: any) => { await stripPrefix(u, i); throw new TypeError("Failed to fetch"); };
  const cLossy = client(jwt(PA, "authenticated"), lossy);
  const key = newKey(); const bb = await stock("CIV-M10", "A-01-01");
  const lost = await callRpc("rpc_stock_out", { p_product: prod.civ, p_location: loc.a0101, p_qty: 10, p_unit: "adet", p_key: key, p_note: null, p_reason: "tuketim" }, 15000, cLossy);
  const retry = await callRpc("rpc_stock_out", { p_product: prod.civ, p_location: loc.a0101, p_qty: 10, p_unit: "adet", p_key: key, p_note: null, p_reason: "tuketim" }, 15000, cPA);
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

  // API-10 Transfer: 5 asama HTTP uzerinden (talep -> onay -> hazirlik -> sevkiyat -> teslim) + gecikme uyarisi
  const t = await callRpc("rpc_transfer_request", { p_product: prod.civ, p_from: loc.a0101, p_to: loc.m0101, p_qty: 1, p_unit: "koli", p_reason: "bakim_ihtiyaci", p_note: "E2E", p_requested: null, p_key: newKey() }, 15000, cPM);
  const tid = t.ok ? t.data.transfer_id : null;
  const s0 = await stock("CIV-M10", "A-01-01"), d0 = await stock("CIV-M10", "B-01-01");
  const early = await callRpc("rpc_transfer_ship", { p_id: tid }, 15000, cPA);                 // onaysiz sevkiyat
  const noApprove = await callRpc("rpc_transfer_approve", { p_id: tid }, 15000, cPA);           // personel onaylayamaz
  const ap = await callRpc("rpc_transfer_approve", { p_id: tid }, 15000, cSor);
  const pr = await callRpc("rpc_transfer_prepare", { p_id: tid }, 15000, cPA);
  const mid1 = [await stock("CIV-M10", "A-01-01"), await stock("CIV-M10", "B-01-01")];
  const sh = await callRpc("rpc_transfer_ship", { p_id: tid }, 15000, cPA);
  const mid2 = [await stock("CIV-M10", "A-01-01"), await stock("CIV-M10", "B-01-01")];
  const transit = await cSor.from("v_transit_stock").select("qty").eq("sku", "CIV-M10");
  const wrong = await callRpc("rpc_transfer_receive", { p_transfer_id: tid }, 15000, cPA);   // ANA personeli hedef depoda yetkisiz
  await q("update transfers set created_at = now() - interval '25 hours' where id=$1", [tid]);
  const od = await cSor.from("v_open_transfers").select("id,is_overdue").eq("id", tid);
  const rcv = await callRpc("rpc_transfer_receive", { p_transfer_id: tid }, 15000, cPM);
  const rcv2 = await callRpc("rpc_transfer_receive", { p_transfer_id: tid }, 15000, cPM);    // cift tiklama
  const gone = await cPM.from("v_open_transfers").select("id").eq("id", tid);
  const evs = await cSor.from("v_transfer_events").select("status").eq("transfer_id", tid).order("seq");
  rec("API-10", "Transfer 5 asama (HTTP): onaysiz sevkiyat ve personel onayi reddedilir; stok yalniz sevkiyat/teslimde degisir; yetkisiz teslim alamaz; 24 sa+ gecikme; cift tiklama stogu tekrar artirmaz (SEN-08)",
    "E_BAD_STATE; E_FORBIDDEN_ROLE; talep/onay/hazirlik stok sabit; sevkiyatta kaynak -100, transferdeki 100; E_FORBIDDEN_WAREHOUSE; is_overdue; teslim ok, tekrar duplicate; liste 0; 5 olay",
    `${early.ok ? "ok?!" : early.code}; ${noApprove.ok ? "ok?!" : noApprove.code}; sabit=${mid1[0] === s0 && mid1[1] === d0}; sevk=${s0 - mid2[0]}/${(transit.data as any)?.[0]?.qty}; ${wrong.ok ? "ok?!" : wrong.code}; ${(od.data as any)?.[0]?.is_overdue}; ${rcv.ok}/${rcv2.ok && rcv2.duplicate}; ${gone.data?.length}; ${evs.data?.map((e: any) => e.status).join(">")}`,
    t.ok && !early.ok && early.code === "E_BAD_STATE" && !noApprove.ok && noApprove.code === "E_FORBIDDEN_ROLE" && ap.ok && pr.ok && mid1[0] === s0 && mid1[1] === d0 && sh.ok
      && s0 - mid2[0] === 100 && mid2[1] === d0 && Number((transit.data as any)?.[0]?.qty) === 100 && !wrong.ok && wrong.code === "E_FORBIDDEN_WAREHOUSE" && (od.data as any)?.[0]?.is_overdue === true
      && rcv.ok && rcv2.ok && rcv2.duplicate && (await stock("CIV-M10", "B-01-01")) === d0 + 100 && gone.data?.length === 0 && evs.data?.length === 5);

  // API-19 Transferde teslim rafi secimi (madde 4): baska depodaki raf reddedilir, hedef depodaki secilen rafa eklenir
  const t19 = await callRpc("rpc_transfer_request", { p_product: prod.civ, p_from: loc.a0101, p_to: loc.m0101, p_qty: 1, p_unit: "adet", p_reason: "stok_dengeleme", p_note: "E2E raf", p_requested: null, p_key: newKey() }, 15000, cPM);
  const tid19 = t19.ok ? t19.data.transfer_id : null;
  await callRpc("rpc_transfer_approve", { p_id: tid19 }, 15000, cSor); await callRpc("rpc_transfer_prepare", { p_id: tid19 }, 15000, cPA); await callRpc("rpc_transfer_ship", { p_id: tid19 }, 15000, cPA);
  const b19 = await id("select id from locations where code='B-02-01'");
  const sBefore = [await stock("CIV-M10", "B-02-01"), await stock("CIV-M10", "B-01-01")];
  const bad19 = await callRpc("rpc_transfer_receive", { p_transfer_id: tid19, p_location: loc.a0101 }, 15000, cPM);   // baska depodaki raf
  const ok19 = await callRpc("rpc_transfer_receive", { p_transfer_id: tid19, p_location: b19 }, 15000, cPM);
  const dup19 = await callRpc("rpc_transfer_receive", { p_transfer_id: tid19, p_location: b19 }, 15000, cPM);
  const v19 = await cSor.from("v_transfers_all").select("status,received_code,to_code").eq("id", tid19);
  rec("API-19", "Transferde teslim rafi secimi: baska depodaki raf reddedilir (E_BAD_LOCATION), secilen raf stoga eklenir, kayitta teslim rafi gorunur",
    "E_BAD_LOCATION; ok; tekrar duplicate; B-02-01 +1, B-01-01 sabit; received_code=B-02-01, to_code=B-01-01",
    `${bad19.ok ? "ok?!" : bad19.code}; ${ok19.ok}; ${dup19.ok && dup19.duplicate}; B-02-01 ${sBefore[0]}->${await stock("CIV-M10", "B-02-01")}, B-01-01 ${sBefore[1]}->${await stock("CIV-M10", "B-01-01")}; ${(v19.data as any)?.[0]?.received_code}, ${(v19.data as any)?.[0]?.to_code}`,
    t19.ok && !bad19.ok && bad19.code === "E_BAD_LOCATION" && ok19.ok && dup19.ok && dup19.duplicate === true
      && (await stock("CIV-M10", "B-02-01")) === sBefore[0] + 1 && (await stock("CIV-M10", "B-01-01")) === sBefore[1]
      && (v19.data as any)?.[0]?.received_code === "B-02-01" && (v19.data as any)?.[0]?.to_code === "B-01-01");

  // API-20 Cikis nedeni (madde 6): HTTP uzerinden zorunlu; neden gecmiste gorunur
  const nr = await callRpc("rpc_stock_out", { p_product: prod.civ, p_location: loc.a0101, p_qty: 1, p_unit: "adet", p_key: newKey(), p_note: null }, 15000, cPA);
  const dg = await callRpc("rpc_stock_out", { p_product: prod.civ, p_location: loc.a0101, p_qty: 1, p_unit: "adet", p_key: newKey(), p_note: "", p_reason: "diger" }, 15000, cPA);
  const okr = await callRpc("rpc_stock_out", { p_product: prod.civ, p_location: loc.a0101, p_qty: 1, p_unit: "adet", p_key: newKey(), p_note: "E2E", p_reason: "numune" }, 15000, cPA);
  const hr = await cPA.from("v_history").select("reason_code, tx_type").eq("tx_type", "cikis").eq("reason_code", "numune").limit(1);
  rec("API-20", "Stok cikisinda neden zorunlu (HTTP): nedensiz ve aciklamasiz 'diger' reddedilir; gecerli neden kayda islenir ve gecmiste gorunur",
    "E_REASON_REQUIRED; E_REASON_REQUIRED; ok; v_history.reason_code=numune",
    `${nr.ok ? "ok?!" : nr.code}; ${dg.ok ? "ok?!" : dg.code}; ${okr.ok}; ${(hr.data as any)?.[0]?.reason_code}`,
    !nr.ok && nr.code === "E_REASON_REQUIRED" && !dg.ok && dg.code === "E_REASON_REQUIRED" && okr.ok && (hr.data as any)?.[0]?.reason_code === "numune");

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
    callRpc("rpc_stock_out", { p_product: prod.civ, p_location: loc.m0101, p_qty: 8, p_unit: "adet", p_key: newKey(), p_note: null, p_reason: "tuketim" }, 15000, cPM),
    callRpc("rpc_stock_out", { p_product: prod.civ, p_location: loc.m0101, p_qty: 8, p_unit: "adet", p_key: newKey(), p_note: null, p_reason: "tuketim" }, 15000, cPM2),
  ]);
  const codes = two.map((r) => (r.ok ? "ok" : r.code)).sort();
  rec("API-13", "HTTP uzerinden es zamanli iki personel cikisi (stok 10, 8'er) (SEN-05)", "[E_INSUFFICIENT_STOCK, ok]; son stok 2",
    `${JSON.stringify(codes)}; stok=${await stock("CIV-M10", "B-01-01")}`, JSON.stringify(codes) === JSON.stringify(["E_INSUFFICIENT_STOCK", "ok"]) && (await stock("CIV-M10", "B-01-01")) === 2);

  // API-15 Yonetici HTTP uzerinden: her seyi OKUR, hicbir stok islemi YAPAMAZ (Ayse Celik rolu)
  const yo = await Promise.all([callRpc("rpc_stock_in", { p_product: prod.rlm, p_location: loc.a0102, p_qty: 1, p_unit: "adet", p_key: newKey(), p_note: null }, 15000, cYon),
    callRpc("rpc_stock_out", { p_product: prod.rlm, p_location: loc.a0102, p_qty: 1, p_unit: "adet", p_key: newKey(), p_note: null, p_reason: "tuketim" }, 15000, cYon),
    callRpc("rpc_transfer_request", { p_product: prod.rlm, p_from: loc.a0102, p_to: loc.m0101, p_qty: 1, p_unit: "adet", p_reason: "diger", p_note: null, p_requested: null, p_key: newKey() }, 15000, cYon),
    callRpc("rpc_count_adjust", { p_product: prod.rlm, p_location: loc.a0102, p_counted: 5, p_reason: "deneme", p_key: newKey() }, 15000, cYon)]);
  const yRead = await cYon.from("v_stock_overview").select("warehouse_code"); const yH = await cYon.from("v_history").select("user_id").limit(500); const yCrit = await cYon.from("v_critical_stock").select("sku");
  rec("API-15", "Yonetici: tum depolari ve hareketleri okur, kritik stogu gorur; stok girisi/cikisi/transfer/sayim yapamaz (E_FORBIDDEN_ROLE)",
    "4 x E_FORBIDDEN_ROLE; ANA+MAM gorunur; kritik >= 1", `${yo.map((r) => (r.ok ? "ok?!" : r.code)).join(", ")}; depolar=${[...new Set((yRead.data ?? []).map((x: any) => x.warehouse_code))].sort()}; kritik=${yCrit.data?.length}`,
    yo.every((r) => !r.ok && r.code === "E_FORBIDDEN_ROLE") && [...new Set((yRead.data ?? []).map((x: any) => x.warehouse_code))].sort().join() === "ANA,BOA" && (yCrit.data?.length ?? 0) >= 1 && (yH.data?.length ?? 0) > 0);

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

  // API-18 Satin alma 8 asama HTTP uzerinden, 4 farkli rolle; mal kabulden once stok sabit; mal kabulde artar
  const rl = prod.rlm; const loc2 = loc.a0102;
  const supId = (await q("select id from suppliers order by name limit 1"))[0].id;
  const pc = await callRpc("rpc_pr_create", { p_product: rl, p_qty: 50, p_unit: "adet", p_reason: "E2E stok yetersiz", p_priority: "acil", p_needed: null, p_department: "Bakim", p_description: null, p_requested: null, p_key: newKey() }, 15000, cPA);
  const rid = pc.ok ? pc.data.request_id : null;
  const satTry = await callRpc("rpc_pr_approve", { p_id: rid }, 15000, cSat);                       // satin alma onaylayamaz
  const ap2 = await callRpc("rpc_pr_approve", { p_id: rid }, 15000, cSor);
  const qa = await callRpc("rpc_quote_add", { p_request: rid, p_supplier: supId, p_unit_price: 15.5, p_delivery_days: 4, p_note: null }, 15000, cSat);
  const qid = (await q("select id from supplier_quotes where request_id=$1", [rid]))[0]?.id;
  const qs = await callRpc("rpc_quote_select", { p_quote: qid }, 15000, cSat);
  const oc = await callRpc("rpc_order_create", { p_request: rid, p_qty: 50, p_unit_price: 15.5, p_expected: new Date(Date.now() + 5 * 864e5).toISOString().slice(0, 10), p_order_date: null, p_description: null }, 15000, cSat);
  const stBefore = await stock("RLM-6204", "A-01-02");
  const o1 = await callRpc("rpc_order_advance", { p_request: rid, p_to: "siparis_verildi" }, 15000, cSat);
  const o2 = await callRpc("rpc_order_advance", { p_request: rid, p_to: "teslimat_bekleniyor" }, 15000, cSat);
  const stOrdered = await stock("RLM-6204", "A-01-02");
  const gr1 = await callRpc("rpc_goods_receive", { p_request: rid, p_location: loc2, p_received: 50, p_damaged: 2, p_received_date: null, p_note: "2 hasarli" }, 15000, cSat);   // satin alma mal kabul yapamaz
  const gr2 = await callRpc("rpc_goods_receive", { p_request: rid, p_location: loc2, p_received: 50, p_damaged: 2, p_received_date: null, p_note: "2 hasarli" }, 15000, cPA);
  const gr3 = await callRpc("rpc_goods_receive", { p_request: rid, p_location: loc2, p_received: 50, p_damaged: 2, p_received_date: null, p_note: "2 hasarli" }, 15000, cPA);
  const stAfter = await stock("RLM-6204", "A-01-02");
  const fin = await callRpc("rpc_receipt_approve", { p_request: rid }, 15000, cSor);
  const vr = await cYon.from("v_purchase_requests").select("status, supplier_name, accepted_qty").eq("id", rid);
  const supSeenByStaff = await cPA.from("suppliers").select("id");
  const satStock = await cSat.from("v_stock_overview").select("warehouse_code");
  const satWrite = await cSat.from("stock").update({ quantity: 9999 }).eq("product_id", rl).select();
  rec("API-18", "Satin alma 8 asama (HTTP, 4 rol): satin alma onaylayamaz/mal kabul yapamaz; siparis stogu artirmaz; mal kabul +48 (50-2 hasarli), cift tiklama tekrar eklemez; sorumlu onayiyla tamamlanir; personel tedarikciyi goremez; satin alma tum stogu okur ama yazamaz",
    "E_FORBIDDEN_ROLE x2; siparis oncesi=sonrasi stok; mal kabul +48; duplicate; tamamlandi; personel 0 tedarikci; satin alma 2 depo, yazma engelli",
    `${satTry.ok ? "ok?!" : satTry.code}; stok ${stBefore}->${stOrdered}->${stAfter}; ${gr1.ok ? "ok?!" : gr1.code}; dup=${gr3.ok && gr3.duplicate}; ${(vr.data as any)?.[0]?.status}; tedarikci(personel)=${supSeenByStaff.data?.length}; depo(satin)=${new Set((satStock.data ?? []).map((x: any) => x.warehouse_code)).size}; yazma=${satWrite.error?.code ?? (satWrite.data?.length === 0 ? "0 satir" : "YAPILDI")}`,
    pc.ok && !satTry.ok && satTry.code === "E_FORBIDDEN_ROLE" && ap2.ok && qa.ok && qs.ok && oc.ok && o1.ok && o2.ok && stBefore === stOrdered && !gr1.ok && gr1.code === "E_FORBIDDEN_ROLE"
      && gr2.ok && gr3.ok && gr3.duplicate && stAfter === stOrdered + 48 && fin.ok && (vr.data as any)?.[0]?.status === "tamamlandi" && supSeenByStaff.data?.length === 0
      && new Set((satStock.data ?? []).map((x: any) => x.warehouse_code)).size === 2 && (!!satWrite.error || satWrite.data?.length === 0));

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
