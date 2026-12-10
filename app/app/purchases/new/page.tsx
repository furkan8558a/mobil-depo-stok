"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import Shell from "@/components/Shell";
import ProductPicker, { Product } from "@/components/ProductPicker";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { callRpc, newKey } from "@/lib/rpc";
import { PRIORITY_LABEL, num, saNo, todayIst } from "@/lib/format";

type Note = { kind: "ok" | "err" | "warn"; text: string } | null;

export default function NewPurchase() {
  const { profile } = useAuth();
  const [product, setProduct] = useState<Product | null>(null);
  const [stocks, setStocks] = useState<{ warehouse_code: string; warehouse_name: string; quantity: number }[]>([]);
  const [qty, setQty] = useState(""); const [unit, setUnit] = useState("");
  const [reason, setReason] = useState(""); const [prio, setPrio] = useState("normal");
  const [date, setDate] = useState(todayIst()); const [needed, setNeeded] = useState("");
  const [dept, setDept] = useState(""); const [desc, setDesc] = useState("");
  const [key, setKey] = useState(newKey());
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<Note>(null);
  const [done, setDone] = useState<{ no: string; id: string } | null>(null);

  useEffect(() => { if (profile?.department) setDept(profile.department); }, [profile]);
  useEffect(() => {
    if (!product) { setStocks([]); return; }
    supabase.rpc("product_stock_all", { p_product: product.id }).then(({ data }) => setStocks((data as any) ?? []));
  }, [product]);

  const unitNow = unit || product?.base_unit || "";
  const qn = Number(qty.replace(",", "."));
  const total = stocks.reduce((a, s) => a + Number(s.quantity), 0);
  const enough = product && isFinite(qn) && qn > 0 && total >= qn * Number(product.product_units?.find((u) => u.unit === unitNow)?.factor ?? 1);

  async function submit() {
    setNote(null);
    if (!product) return setNote({ kind: "err", text: "Ürünü arayıp seçin." });
    if (!qty || !isFinite(qn) || qn <= 0) return setNote({ kind: "err", text: "Talep edilen miktar sıfırdan büyük olmalı." });
    if (!product.allow_decimal && unitNow === product.base_unit && !Number.isInteger(qn)) return setNote({ kind: "err", text: `${product.sku} için kesirli ${product.base_unit} girilemez.` });
    if (reason.trim().length < 3) return setNote({ kind: "err", text: "Talep nedenini yazın (en az 3 karakter)." });
    if (needed && needed < date) return setNote({ kind: "err", text: "İhtiyaç duyulan tarih talep tarihinden önce olamaz." });
    setBusy(true);
    const r = await callRpc("rpc_pr_create", { p_product: product.id, p_qty: qn, p_unit: unitNow, p_reason: reason, p_priority: prio, p_needed: needed || null, p_department: dept || null, p_description: desc || null, p_requested: date, p_key: key });
    setBusy(false);
    if (r.ok) { setDone({ no: saNo(Number(r.data?.request_no)), id: String(r.data?.request_id) }); setKey(newKey()); }
    else setNote({ kind: r.uncertain ? "warn" : "err", text: r.message });
  }

  if (done) return (
    <Shell title="Yeni satın alma talebi" roles={["personel", "sorumlu"]}>
      <div className="notice ok" role="status"><b>{done.no}</b> talebi oluşturuldu (aşama: Talep Oluşturuldu). Depo sorumlusu onaylayınca satın alma personeli tedarikçi seçip sipariş verecek. Stok yalnızca mal kabulde artar.</div>
      <div className="btnrow"><Link className="btn" href={`/purchases/${done.id}`}>Talebi görüntüle</Link><Link className="btn ghost" href="/purchases">Listeye dön</Link></div>
    </Shell>
  );

  return (
    <Shell title="Yeni satın alma talebi" roles={["personel", "sorumlu"]}>
      <h1 className="pagetitle">Yeni satın alma talebi</h1>
      <p className="sub">İşletmenin depolarında yeterli stok yoksa dışarıdan tedarik talep edin. Bu işlem depolar arası transferden bağımsızdır.</p>
      {note && <div className={"notice " + note.kind} role={note.kind === "err" ? "alert" : "status"}>{note.text}</div>}
      <div className="card">
        <div className="grid2">
          <div><label className="lbl" style={{ marginTop: 0 }}>Talep numarası</label><input className="inp" readOnly value="Otomatik (kayıttan sonra SA-0001 biçiminde atanır)" /></div>
          <div><label className="lbl" style={{ marginTop: 0 }}>Talep eden kişi</label><input className="inp" readOnly value={profile?.full_name ?? ""} /></div>
        </div>
        <div style={{ marginTop: 12 }}><ProductPicker selected={product} onSelect={(p) => { setProduct(p); setUnit(""); }} /></div>
        {product && (
          <div className="card" style={{ marginTop: 12, background: "var(--blue-soft)", boxShadow: "none" }}>
            <b>{product.sku} – tüm depolardaki stok</b>
            <div className="tablewrap"><table><tbody>
              {stocks.map((s) => <tr key={s.warehouse_code}><td>{s.warehouse_name}</td><td><b>{num(s.quantity)}</b> {product.base_unit}</td></tr>)}
              <tr><td><b>Toplam</b></td><td><b>{num(total)}</b> {product.base_unit} (kritik seviye: {num(product.critical_level)})</td></tr>
            </tbody></table></div>
            {isFinite(qn) && qn > 0 && enough && <div className="notice warn">İşletme genelinde bu miktar kadar stok görünüyor. Önce depolar arası transfer ile karşılanıp karşılanamayacağını kontrol edin.</div>}
            {total === 0 && <div className="notice ok">Hiçbir depoda stok yok; satın alma gerekli.</div>}
          </div>
        )}
        {product && (
          <div className="grid2">
            <div><label className="lbl" htmlFor="q">Talep edilen miktar<span className="req" title="Zorunlu alan" aria-label="zorunlu" /></label><input id="q" className="inp" inputMode="decimal" placeholder="0" value={qty} onChange={(e) => setQty(e.target.value)} /></div>
            <div><label className="lbl" htmlFor="u">Ölçü birimi</label>
              <select id="u" className="inp" value={unitNow} onChange={(e) => setUnit(e.target.value)}>
                <option value={product.base_unit}>{product.base_unit}</option>
                {(product.product_units ?? []).map((u) => <option key={u.unit} value={u.unit}>{u.unit} (={num(u.factor)} {product.base_unit})</option>)}</select></div>
          </div>
        )}
        <label className="lbl" htmlFor="rs">Talep nedeni<span className="req" title="Zorunlu alan" aria-label="zorunlu" /></label>
        <input id="rs" className="inp" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Örn. Ana depo ve bakım-onarım deposunda stok yok" />
        <div className="grid2">
          <div><label className="lbl" htmlFor="pr">Öncelik</label><select id="pr" className="inp" value={prio} onChange={(e) => setPrio(e.target.value)}>{Object.entries(PRIORITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
          <div><label className="lbl" htmlFor="dp">Departman</label><input id="dp" className="inp" value={dept} onChange={(e) => setDept(e.target.value)} /></div>
          <div><label className="lbl" htmlFor="d1">Talep tarihi</label><input id="d1" type="date" className="inp" value={date} onChange={(e) => setDate(e.target.value)} /></div>
          <div><label className="lbl" htmlFor="d2">İhtiyaç duyulan tarih</label><input id="d2" type="date" className="inp" min={date} value={needed} onChange={(e) => setNeeded(e.target.value)} /></div>
        </div>
        <label className="lbl" htmlFor="ds">Açıklama (isteğe bağlı)</label>
        <input id="ds" className="inp" maxLength={300} value={desc} onChange={(e) => setDesc(e.target.value)} />
        <button className="btn" disabled={busy} onClick={submit}>{busy ? "Gönderiliyor…" : "Talebi oluştur"}</button>
      </div>
    </Shell>
  );
}
