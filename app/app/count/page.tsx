"use client";
import { useEffect, useState } from "react";
import Shell from "@/components/Shell";
import ProductPicker, { Product } from "@/components/ProductPicker";
import WarehouseShelfSelect from "@/components/WarehouseShelfSelect";
import { supabase } from "@/lib/supabase";
import { callRpc, newKey } from "@/lib/rpc";
import { dt, num } from "@/lib/format";

export default function Count() {
  const [loc, setLoc] = useState(""); const [locLabel, setLocLabel] = useState("");
  const [product, setProduct] = useState<Product | null>(null);
  const [sys, setSys] = useState<number | null>(null);
  const [counted, setCounted] = useState(""); const [reason, setReason] = useState("");
  const [key, setKey] = useState(newKey());
  const [note, setNote] = useState<{ kind: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [recent, setRecent] = useState<any[]>([]);

  const loadRecent = () => supabase.from("v_history").select("*").eq("tx_type", "sayim_duzeltme").order("created_at", { ascending: false }).limit(6).then(({ data }) => setRecent(data ?? []));
  useEffect(() => { loadRecent(); }, []);
  useEffect(() => {
    setSys(null);
    if (!product || !loc) return;
    supabase.from("stock").select("quantity").eq("product_id", product.id).eq("location_id", loc).maybeSingle().then(({ data }) => setSys(Number((data as any)?.quantity ?? 0)));
  }, [product, loc]);

  const cn = Number(counted.replace(",", "."));
  const diff = sys !== null && counted !== "" && isFinite(cn) ? Math.round((cn - sys) * 1000) / 1000 : null;

  async function submit() {
    if (!product || !loc) return;
    setBusy(true); setNote(null);
    const r = await callRpc("rpc_count_adjust", { p_product: product.id, p_location: loc, p_counted: cn, p_reason: reason, p_key: key });
    setBusy(false);
    if (r.ok) {
      setNote({ kind: "ok", text: r.duplicate ? "Bu sayım daha önce kaydedilmişti." : `Sayım kaydedildi. Eski: ${num(r.data.system_qty)} · Yeni: ${num(r.data.balance_after)} · Fark: ${num(r.data.diff)} ${product.base_unit}` });
      setProduct(null); setCounted(""); setReason(""); setKey(newKey()); loadRecent();
    } else setNote({ kind: r.uncertain ? "warn" : "err", text: r.message });
  }

  return (
    <Shell title="Sayım ve Düzeltme" roles={["sorumlu"]}>
      <h1 className="pagetitle">Stok sayımı ve fark düzeltme</h1>
      <p className="sub">Fiziksel sayım sonucunu girin; fark gerekçeyle “Sayım düzeltme” olarak kaydedilir.</p>
      {note && <div className={"notice " + note.kind} role="status">{note.text}</div>}
      <div className="card">
        <WarehouseShelfSelect label="Depo ve raf" value={loc} onChange={(id, t) => { setLoc(id); setLocLabel(t); }} mine={false} />
        <div style={{ marginTop: 12 }}><ProductPicker selected={product} onSelect={setProduct} /></div>
        {product && loc && (
          <>
            <p>Sistem stoğu ({locLabel}): <b>{sys === null ? "…" : num(sys)} {product.base_unit}</b></p>
            <label className="lbl" htmlFor="c">Fiziksel sayım sonucu ({product.base_unit})<span className="req" title="Zorunlu alan" aria-label="zorunlu" /></label>
            <input id="c" className="inp" inputMode="decimal" value={counted} onChange={(e) => setCounted(e.target.value)} />
            {diff !== null && diff !== 0 && <div className="notice warn">Fark: <b>{diff > 0 ? "+" : ""}{num(diff)} {product.base_unit}</b> — gerekçe yazmanız zorunludur.</div>}
            {diff === 0 && <div className="notice ok">Sayım sistemle uyumlu; düzeltme gerekmez.</div>}
            <label className="lbl" htmlFor="rs">Gerekçe {diff ? <>(zorunlu)<span className="req" title="Zorunlu alan" aria-label="zorunlu" /></> : ""}</label>
            <input id="rs" className="inp" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Örn. fire, sızıntı, hatalı giriş" />
            <button className="btn" disabled={busy || diff === null} onClick={submit}>{busy ? "Kaydediliyor…" : "Sayımı onayla ve kaydet"}</button>
          </>
        )}
      </div>
      <h2>Son sayım düzeltmeleri</h2>
      <div className="card tablewrap" style={{ padding: 0 }}>{recent.length === 0 ? <p className="muted" style={{ padding: 16 }}>Henüz sayım düzeltmesi yok.</p> :
        <table><thead><tr><th>Tarih</th><th>Ürün</th><th>Raf</th><th>Fark</th><th>Yeni stok</th><th>Kullanıcı</th><th>Gerekçe</th></tr></thead>
          <tbody>{recent.map((r) => <tr key={r.id}><td>{dt(r.created_at)}</td><td>{r.sku}</td><td>{r.warehouse_code}/{r.location_code}</td><td className={Number(r.delta) >= 0 ? "pos" : "neg"}>{Number(r.delta) > 0 ? "+" : ""}{num(r.delta)}</td><td>{num(r.balance_after)}</td><td>{r.user_name}</td><td className="muted">{r.note}</td></tr>)}</tbody></table>}</div>
    </Shell>
  );
}
