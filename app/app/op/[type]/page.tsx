"use client";
import { useParams } from "next/navigation";
import { useState } from "react";
import Shell from "@/components/Shell";
import ProductPicker, { Product } from "@/components/ProductPicker";
import WarehouseShelfSelect from "@/components/WarehouseShelfSelect";
import { callRpc, newKey } from "@/lib/rpc";
import { num, OUT_REASON } from "@/lib/format";

const CFG: Record<string, { title: string; fn: string; save: string }> = {
  in: { title: "Stok Girişi", fn: "rpc_stock_in", save: "Girişi kaydet" },
  out: { title: "Stok Çıkışı", fn: "rpc_stock_out", save: "Çıkışı kaydet" },
};
type Note = { kind: "ok" | "err" | "warn"; text: string } | null;

export default function Operation() {
  const { type } = useParams<{ type: string }>();
  const cfg = CFG[type];
  const [loc, setLoc] = useState(""); const [locLabel, setLocLabel] = useState("");
  const [toLoc, setToLoc] = useState(""); const [toLabel, setToLabel] = useState("");
  const [product, setProduct] = useState<Product | null>(null);
  const [outReason, setOutReason] = useState("");
  const [qty, setQty] = useState(""); const [unit, setUnit] = useState(""); const [noteTxt, setNoteTxt] = useState("");
  const [step, setStep] = useState<"form" | "confirm">("form");
  const [key, setKey] = useState(newKey());   // başarıya kadar aynı: yeniden gönderim güvenli (çift kayıt oluşmaz)
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);

  if (!cfg) return <Shell title="İşlem"><div className="notice err">Bilinmeyen işlem türü.</div></Shell>;
  const tr = false;
  const unitNow = unit || product?.base_unit || "";
  const qn = Number(qty.replace(",", "."));

  function review() {
    setNote(null);
    if (!loc) return setNote({ kind: "err", text: tr ? "Önce kaynak depo ve rafı seçin." : "Önce depo ve rafı seçin." });
    if (tr && !toLoc) return setNote({ kind: "err", text: "Hedef depo ve rafı seçin." });
    if (!product) return setNote({ kind: "err", text: "Ürünü arayıp seçin." });
    if (!qty || !isFinite(qn) || qn <= 0) return setNote({ kind: "err", text: "Miktar sıfırdan büyük bir sayı olmalı." });
    if (!product.allow_decimal && unitNow === product.base_unit && !Number.isInteger(qn)) return setNote({ kind: "err", text: `${product.sku} için kesirli ${product.base_unit} girilemez.` });
    if (type === "out" && !outReason) return setNote({ kind: "err", text: "Çıkış nedenini seçin." });
    if (type === "out" && outReason === "diger" && noteTxt.trim().length < 3) return setNote({ kind: "err", text: "“Diğer” nedeni için açıklama yazın." });
    setStep("confirm");
  }

  async function submit() {
    if (!product) return;
    setBusy(true); setNote(null);
    const base = { p_product: product.id, p_qty: qn, p_unit: unitNow, p_key: key, p_note: noteTxt || null, ...(type === "out" ? { p_reason: outReason } : {}) };
    const r = await callRpc(cfg.fn, tr ? { ...base, p_from: loc, p_to: toLoc } : { ...base, p_location: loc });
    setBusy(false);
    if (r.ok) {
      const bal = r.data?.balance_after;
      setNote({ kind: "ok", text: r.duplicate ? `Bu işlem daha önce kaydedilmişti; tekrar işlenmedi. Güncel bakiye: ${num(bal)}`
        : tr ? "Transfer başlatıldı; ürün yolda. Hedef depo teslim alınca stoğa eklenecek."
        : `Kaydedildi. Rafın yeni stok miktarı: ${num(bal)} ${product.base_unit}` });
      setProduct(null); setQty(""); setUnit(""); setNoteTxt(""); setOutReason(""); setStep("form"); setKey(newKey());
    } else {
      setNote({ kind: r.uncertain ? "warn" : "err", text: r.message });
      if (!r.uncertain) setStep("form");   // kesin hata: düzelt; belirsiz: aynı anahtarla yeniden gönder
    }
  }

  return (
    <Shell title={cfg.title} roles={["personel"]}>
      <h1 className="pagetitle">{cfg.title}</h1>
      {note && <div className={"notice " + note.kind} role={note.kind === "err" ? "alert" : "status"}>{note.text}</div>}
      {step === "form" ? (
        <div className="card">
          <WarehouseShelfSelect label={tr ? "Kaynak depo ve raf" : "Depo ve raf"} value={loc} onChange={(id, t) => { setLoc(id); setLocLabel(t); }} mine />
          {tr && <WarehouseShelfSelect label="Hedef depo ve raf" value={toLoc} onChange={(id, t) => { setToLoc(id); setToLabel(t); }} mine={false} exclude={loc} />}
          <div style={{ marginTop: 12 }}><ProductPicker selected={product} onSelect={(p) => { setProduct(p); setUnit(""); }} /></div>
          {product && (
            <>
              <label className="lbl" htmlFor="q">Miktar<span className="req" title="Zorunlu alan" aria-label="zorunlu" /></label>
              <div className="qty">
                <input id="q" className="inp" autoFocus inputMode="decimal" placeholder="0" value={qty} onChange={(e) => setQty(e.target.value)} />
                <select className="inp" aria-label="Birim" value={unitNow} onChange={(e) => setUnit(e.target.value)}>
                  <option value={product.base_unit}>{product.base_unit}</option>
                  {(product.product_units ?? []).map((u) => <option key={u.unit} value={u.unit}>{u.unit} (={num(u.factor)} {product.base_unit})</option>)}
                </select>
              </div>
              {type === "out" && (<>
                <label className="lbl" htmlFor="rs">Çıkış nedeni<span className="req" title="Zorunlu alan" aria-label="zorunlu" /></label>
                <select id="rs" className="inp" value={outReason} onChange={(e) => setOutReason(e.target.value)}>
                  <option value="">Neden seçin…</option>
                  {Object.entries(OUT_REASON).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </>)}
              <label className="lbl" htmlFor="n">Açıklama {type === "out" && outReason === "diger" ? <span className="req" title="Zorunlu alan" aria-label="zorunlu" /> : "(isteğe bağlı)"}</label>
              <input id="n" className="inp" maxLength={200} value={noteTxt} onChange={(e) => setNoteTxt(e.target.value)} />
            </>
          )}
          <button className="btn" onClick={review}>Gözden geçir</button>
        </div>
      ) : (
        <div className="card">
          <b>Kaydetmeden önce kontrol edin</b>
          <div className="tablewrap"><table><tbody>
            <tr><td>{tr ? "Kaynak" : "Depo / raf"}</td><td><b>{locLabel}</b></td></tr>
            {tr && <tr><td>Hedef</td><td><b>{toLabel}</b><div className="muted">Teslim alınana kadar “Yolda” görünür</div></td></tr>}
            <tr><td>Ürün</td><td>{product?.sku} – {product?.name}</td></tr>
            <tr><td>Miktar</td><td><b>{qty} {unitNow}</b></td></tr>
            {type === "out" && <tr><td>Çıkış nedeni</td><td>{OUT_REASON[outReason]}</td></tr>}
            {noteTxt && <tr><td>Açıklama</td><td>{noteTxt}</td></tr>}
          </tbody></table></div>
          <button className="btn" disabled={busy} onClick={submit}>{busy ? "Kaydediliyor…" : cfg.save}</button>
          <button className="btn ghost" disabled={busy} onClick={() => setStep("form")}>Geri dön ve düzelt</button>
        </div>
      )}
    </Shell>
  );
}
