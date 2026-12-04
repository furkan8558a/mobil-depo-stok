"use client";
import { useEffect, useState } from "react";
import Shell from "@/components/Shell";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { num } from "@/lib/format";

const clean = (s: string) => s.replace(/[^0-9A-Za-zÇĞİÖŞÜçğıöşü .\-]/g, "").trim();
type P = { id: string; sku: string; name: string; description: string | null; base_unit: string; critical_level: number };

export default function StockQuery() {
  const { profile } = useAuth();
  const [term, setTerm] = useState("");
  const [list, setList] = useState<P[]>([]);
  const [rows, setRows] = useState<any[]>([]);
  const [sel, setSel] = useState<P | null>(null);
  const [loading, setLoading] = useState(true);
  const over = profile?.role !== "personel";
  const [transit, setTransit] = useState<Record<string, number>>({});
  useEffect(() => { supabase.from("v_transit_stock").select("product_id, qty").then(({ data }) => setTransit(Object.fromEntries((data ?? []).map((x: any) => [x.product_id, Number(x.qty)])))); }, []);

  useEffect(() => {
    const t = clean(term);
    const h = setTimeout(async () => {
      setLoading(true);
      let q = supabase.from("products").select("id, sku, name, description, base_unit, critical_level").eq("is_active", true).order("sku").limit(50);
      if (t.length >= 2) q = q.or(`sku.ilike.%${t}%,name.ilike.%${t}%,barcode.eq.${t}`);
      const { data } = await q; setList((data as any) ?? []); setLoading(false);
    }, 250);
    return () => clearTimeout(h);
  }, [term]);

  useEffect(() => {
    // listedeki ürünlerin stok toplamları (RLS: personel yalnız kendi deposunu görür)
    if (!list.length) { setRows([]); return; }
    supabase.from("v_stock_overview").select("product_id, warehouse_code, warehouse_name, location_code, quantity").in("product_id", list.map((x) => x.id)).order("warehouse_code").order("location_code").then(({ data }) => setRows(data ?? []));
  }, [list]);

  const total = (id: string) => rows.filter((r) => r.product_id === id).reduce((a, r) => a + Number(r.quantity), 0);
  const detail = sel ? rows.filter((r) => r.product_id === sel.id) : [];

  return (
    <Shell title="Ürün ve Stok Sorgula">
      <h1 className="pagetitle">Ürün ve stok sorgulama</h1>
      <p className="sub">Ürün koduna veya adına göre arayın; ürüne dokunarak tüm depo ve raflardaki stok durumunu görün.</p>
      <div className="card"><label className="lbl" htmlFor="s" style={{ marginTop: 0 }}>Ürün kodu veya adı</label>
        <input id="s" className="inp" inputMode="search" autoComplete="off" placeholder="Örn. RLM-6204, rulman, yağ" value={term} onChange={(e) => setTerm(e.target.value)} /></div>
      {loading && <p className="muted">Aranıyor…</p>}
      {!loading && list.length === 0 && <div className="notice warn">Bu aramayla ürün bulunamadı. Kodu kontrol edin veya ürün adının bir kısmını yazın.</div>}
      <div className="two">
        <div>
          {list.map((p) => {
            const t = total(p.id), low = over && t <= Number(p.critical_level);
            return (
              <button key={p.id} className="row" style={sel?.id === p.id ? { borderColor: "var(--blue)", background: "var(--blue-soft)" } : undefined} onClick={() => setSel(p)}>
                <span style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><strong>{p.sku} · {p.name}</strong>{low && <span className="pill err">Kritik</span>}</span>
                <span className="muted">{p.description}</span>
                <span className="muted">Toplam: <b>{num(t)} {p.base_unit}</b> · Kritik seviye: {num(p.critical_level)} {p.base_unit}{transit[p.id] ? <> · Transferdeki stok: <b>{num(transit[p.id])} {p.base_unit}</b></> : null}</span>
              </button>
            );
          })}
        </div>
        {sel && (
          <div className="card" style={{ alignSelf: "start" }}>
            <h2 style={{ marginTop: 0 }}>{sel.sku} – {sel.name}</h2>
            <p className="muted" style={{ marginTop: 0 }}>{sel.description}</p>
            <p className="muted">Ölçü birimi: <b>{sel.base_unit}</b> · Kritik stok seviyesi: <b>{num(sel.critical_level)} {sel.base_unit}</b></p>
            {sel && transit[sel.id] ? <div className="notice warn">Şu an <b>{num(transit[sel.id])} {sel.base_unit}</b> sevkiyatta (transferdeki stok); hiçbir depoda sayılmaz.</div> : null}
            {detail.length === 0 ? <p className="muted">Yetkili olduğunuz depolarda bu ürün için stok kaydı yok.</p> : (
              <div className="tablewrap"><table><thead><tr><th>Depo</th><th>Raf</th><th>Mevcut stok</th></tr></thead>
                <tbody>{detail.map((r, i) => <tr key={i}><td>{r.warehouse_name}</td><td>{r.location_code}</td><td><b>{num(r.quantity)}</b> {sel.base_unit}</td></tr>)}
                  <tr><td colSpan={2}><b>Toplam</b></td><td><b>{num(total(sel.id))}</b> {sel.base_unit}</td></tr></tbody></table></div>)}
            {over && total(sel.id) <= Number(sel.critical_level) && <div className="notice err">Toplam stok kritik seviyenin altında veya eşit.</div>}
          </div>
        )}
      </div>
    </Shell>
  );
}
