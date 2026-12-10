"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import Shell from "@/components/Shell";
import ProductPicker, { Product } from "@/components/ProductPicker";
import WarehouseShelfSelect from "@/components/WarehouseShelfSelect";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { callRpc, newKey } from "@/lib/rpc";
import { TR_REASON, num, todayIst, trNo } from "@/lib/format";

type Note = { kind: "ok" | "err" | "warn"; text: string } | null;

export default function NewTransfer() {
  const { profile } = useAuth();
  const [from, setFrom] = useState(""); const [fromLabel, setFromLabel] = useState(""); const [fromWh, setFromWh] = useState("");
  const [to, setTo] = useState(""); const [toLabel, setToLabel] = useState(""); const [toWh, setToWh] = useState("");
  const [product, setProduct] = useState<Product | null>(null);
  const [stocks, setStocks] = useState<{ warehouse_code: string; warehouse_name: string; quantity: number }[]>([]);
  const [qty, setQty] = useState(""); const [unit, setUnit] = useState("");
  const [reason, setReason] = useState("bakim_ihtiyaci"); const [desc, setDesc] = useState(""); const [date, setDate] = useState(todayIst());
  const [step, setStep] = useState<"form" | "confirm">("form");
  const [key, setKey] = useState(newKey());
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    if (!product) { setStocks([]); return; }
    supabase.rpc("product_stock_all", { p_product: product.id }).then(({ data }) => setStocks((data as any) ?? []));
  }, [product]);

  const unitNow = unit || product?.base_unit || "";
  const qn = Number(qty.replace(",", "."));
  const unitFactor = product && unitNow !== product.base_unit ? Number(product.product_units?.find((u) => u.unit === unitNow)?.factor ?? 1) : 1;
  const baseQty = qn * unitFactor;
  const srcStock = stocks.find((s) => s.warehouse_name === fromWh);
  const over = product && srcStock && isFinite(baseQty) && baseQty > Number(srcStock.quantity);

  function review() {
    setNote(null);
    if (!from) return setNote({ kind: "err", text: "Kaynak depo ve rafı seçin." });
    if (!to) return setNote({ kind: "err", text: "Hedef depo ve rafı seçin." });
    if (fromWh && fromWh === toWh) return setNote({ kind: "err", text: "Kaynak ve hedef depo aynı olamaz (depolar arası transfer)." });
    if (!product) return setNote({ kind: "err", text: "Ürünü arayıp seçin." });
    if (!qty || !isFinite(qn) || qn <= 0) return setNote({ kind: "err", text: "Miktar sıfırdan büyük bir sayı olmalı." });
    if (!product.allow_decimal && unitNow === product.base_unit && !Number.isInteger(qn)) return setNote({ kind: "err", text: `${product.sku} için kesirli ${product.base_unit} girilemez.` });
    if (over) return setNote({ kind: "err", text: `Kaynak depoda yeterli stok yok. Mevcut: ${num(srcStock!.quantity)} ${product.base_unit}, istenen: ${num(baseQty)}.` });
    setStep("confirm");
  }

  async function submit() {
    if (!product) return;
    setBusy(true); setNote(null);
    const r = await callRpc("rpc_transfer_request", { p_product: product.id, p_from: from, p_to: to, p_qty: qn, p_unit: unitNow, p_reason: reason, p_note: desc || null, p_requested: date, p_key: key });
    setBusy(false);
    if (r.ok) { setDone(r.data?.transfer_no ? trNo(Number(r.data.transfer_no)) : "Transfer"); setKey(newKey()); }
    else { setNote({ kind: r.uncertain ? "warn" : "err", text: r.message }); if (!r.uncertain) setStep("form"); }
  }

  if (done) return (
    <Shell title="Yeni transfer talebi" roles={["personel", "sorumlu"]}>
      <div className="notice ok" role="status"><b>{done}</b> talebi oluşturuldu (aşama: Talep Oluşturuldu). Stok miktarları henüz değişmedi; depo sorumlusu onayladıktan sonra süreç ilerler.</div>
      <div className="btnrow"><Link className="btn" href="/transfers">Transferlere git</Link><button className="btn ghost" onClick={() => { setDone(null); setStep("form"); setProduct(null); setQty(""); setDesc(""); }}>Yeni talep</button></div>
    </Shell>
  );

  return (
    <Shell title="Yeni transfer talebi" roles={["personel", "sorumlu"]}>
      <h1 className="pagetitle">Yeni transfer talebi</h1>
      <p className="sub">Bir depodan diğerine stok aktarımı isteyin. Talep onaylanıp sevk edilene kadar stok değişmez.</p>
      {note && <div className={"notice " + note.kind} role={note.kind === "err" ? "alert" : "status"}>{note.text}</div>}
      {step === "form" ? (
        <div className="card">
          <div className="grid2">
            <div><label className="lbl" style={{ marginTop: 0 }}>Transfer numarası</label><input className="inp" readOnly value="Otomatik (kayıttan sonra TR-0001 biçiminde atanır)" /></div>
            <div><label className="lbl" style={{ marginTop: 0 }}>Talep oluşturan kullanıcı</label><input className="inp" readOnly value={profile?.full_name ?? ""} /></div>
          </div>
          <div style={{ marginTop: 12 }}><WarehouseShelfSelect label="Kaynak depo ve raf" value={from} onChange={(id, t, w) => { setFrom(id); setFromLabel(t); setFromWh(w ?? ""); }} mine={false} /></div>
          <div style={{ marginTop: 12 }}><WarehouseShelfSelect label="Hedef depo ve raf" value={to} onChange={(id, t, w) => { setTo(id); setToLabel(t); setToWh(w ?? ""); }} mine={false} exclude={from} /></div>
          <div style={{ marginTop: 12 }}><ProductPicker selected={product} onSelect={(p) => { setProduct(p); setUnit(""); }} /></div>
          {product && stocks.length > 0 && (
            <div className="notice" style={{ background: "var(--blue-soft)", borderColor: "#bfd2fb", color: "var(--navy)" }}>
              <b>Depolardaki stok ({product.sku}):</b>{" "}{stocks.map((s) => `${s.warehouse_name}: ${num(s.quantity)} ${product.base_unit}`).join(" · ")}
              {fromWh && srcStock && <div>Kaynak depo ({fromWh}) mevcut: <b>{num(srcStock.quantity)} {product.base_unit}</b> — bundan fazlası talep edilemez.</div>}
            </div>
          )}
          {product && (
            <>
              <label className="lbl" htmlFor="q">Transfer edilecek miktar<span className="req" title="Zorunlu alan" aria-label="zorunlu" /></label>
              <div className="qty">
                <input id="q" className="inp" inputMode="decimal" placeholder="0" value={qty} onChange={(e) => setQty(e.target.value)} />
                <select className="inp" aria-label="Birim" value={unitNow} onChange={(e) => setUnit(e.target.value)}>
                  <option value={product.base_unit}>{product.base_unit}</option>
                  {(product.product_units ?? []).map((u) => <option key={u.unit} value={u.unit}>{u.unit} (={num(u.factor)} {product.base_unit})</option>)}
                </select>
              </div>
              {over && <div className="notice err">Kaynak depoda yeterli stok yok; bu miktar talep edilemez.</div>}
            </>
          )}
          <div className="grid2">
            <div><label className="lbl" htmlFor="rs">Transfer nedeni</label>
              <select id="rs" className="inp" value={reason} onChange={(e) => setReason(e.target.value)}>{Object.entries(TR_REASON).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <div><label className="lbl" htmlFor="dd">Talep tarihi</label><input id="dd" type="date" className="inp" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          </div>
          <label className="lbl" htmlFor="n">Açıklama (isteğe bağlı)</label>
          <input id="n" className="inp" maxLength={300} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Örn. Bakım ekibi 5 adet rulman talep ediyor" />
          <button className="btn" onClick={review}>Gözden geçir</button>
        </div>
      ) : (
        <div className="card">
          <b>Göndermeden önce kontrol edin</b>
          <div className="tablewrap"><table><tbody>
            <tr><td>Kaynak</td><td><b>{fromLabel}</b></td></tr><tr><td>Hedef</td><td><b>{toLabel}</b></td></tr>
            <tr><td>Ürün</td><td>{product?.sku} – {product?.name}</td></tr>
            <tr><td>Miktar</td><td><b>{qty} {unitNow}</b></td></tr>
            <tr><td>Neden</td><td>{TR_REASON[reason]}</td></tr><tr><td>Talep tarihi</td><td>{date}</td></tr>
            {desc && <tr><td>Açıklama</td><td>{desc}</td></tr>}
            <tr><td>Talep eden</td><td>{profile?.full_name}</td></tr>
          </tbody></table></div>
          <div className="notice warn">Talep oluşturmak stoğu değiştirmez. Stok, ürün sevkiyata çıkınca kaynak depodan düşer; hedef depo teslim alınca artar.</div>
          <button className="btn" disabled={busy} onClick={submit}>{busy ? "Gönderiliyor…" : "Talebi oluştur"}</button>
          <button className="btn ghost" disabled={busy} onClick={() => setStep("form")}>Geri dön ve düzelt</button>
        </div>
      )}
    </Shell>
  );
}
