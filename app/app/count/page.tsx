"use client";
import { useEffect, useState } from "react";
import Shell from "@/components/Shell";
import ProductPicker, { Product } from "@/components/ProductPicker";
import LocationSelect from "@/components/LocationSelect";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { callRpc, newKey } from "@/lib/rpc";

export default function Count() {
  const { profile } = useAuth();
  const [loc, setLoc] = useState("");
  const [product, setProduct] = useState<Product | null>(null);
  const [sys, setSys] = useState<number | null>(null);
  const [counted, setCounted] = useState("");
  const [reason, setReason] = useState("");
  const [key, setKey] = useState(newKey());
  const [note, setNote] = useState<{ kind: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSys(null);
    if (!product || !loc) return;
    supabase.from("stock").select("quantity").eq("product_id", product.id).eq("location_id", loc).maybeSingle()
      .then(({ data }) => setSys(Number((data as any)?.quantity ?? 0)));
  }, [product, loc]);

  if (profile && profile.role !== "sorumlu")
    return <Shell title="Sayım"><div className="notice err">Sayım ve stok düzeltmesi yalnızca depo sorumlusu tarafından yapılabilir.</div></Shell>;

  const cn = Number(counted.replace(",", "."));
  const diff = sys !== null && counted !== "" && isFinite(cn) ? Math.round((cn - sys) * 1000) / 1000 : null;

  async function submit() {
    if (!product || !loc) return;
    setBusy(true); setNote(null);
    const r = await callRpc("rpc_count_adjust", { p_product: product.id, p_location: loc, p_counted: cn, p_reason: reason, p_key: key });
    setBusy(false);
    if (r.ok) {
      setNote({ kind: "ok", text: r.duplicate ? "Bu sayım daha önce kaydedilmişti." : `Sayım kaydedildi. Fark: ${r.data.diff}. Yeni stok: ${r.data.balance_after}` });
      setProduct(null); setCounted(""); setReason(""); setKey(newKey());
    } else setNote({ kind: r.uncertain ? "warn" : "err", text: r.message });
  }

  return (
    <Shell title="Sayım / düzeltme">
      <h1>Sayım ve stok farkı</h1>
      {note && <div className={"notice " + note.kind} role="status">{note.text}</div>}
      <div className="card">
        <LocationSelect label="Raf" value={loc} onChange={(id) => setLoc(id)} onlyMine />
        <div style={{ marginTop: 12 }}><ProductPicker selected={product} onSelect={setProduct} /></div>
        {product && loc && (
          <>
            <p>Sistemdeki stok: <strong>{sys === null ? "…" : sys} {product.base_unit}</strong></p>
            <label className="lbl" htmlFor="c">Sayılan miktar ({product.base_unit})</label>
            <input id="c" className="inp" inputMode="decimal" value={counted} onChange={(e) => setCounted(e.target.value)} />
            {diff !== null && diff !== 0 && <div className="notice warn">Fark: {diff > 0 ? "+" : ""}{diff} {product.base_unit}. Gerekçe yazmanız gerekir.</div>}
            {diff === 0 && <div className="notice ok">Sayım sistemle uyumlu.</div>}
            <label className="lbl" htmlFor="rs">Gerekçe</label>
            <input id="rs" className="inp" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Örn. fire, sızıntı, hatalı giriş" />
            <button className="btn" disabled={busy || diff === null} onClick={submit}>{busy ? "Kaydediliyor…" : "Sayımı kaydet"}</button>
          </>
        )}
      </div>
    </Shell>
  );
}
