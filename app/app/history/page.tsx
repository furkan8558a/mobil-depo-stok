"use client";
import { useEffect, useState } from "react";
import Shell from "@/components/Shell";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { TX_LABEL, OUT_REASON_SHORT, dt, num } from "@/lib/format";

export default function History() {
  const { profile } = useAuth();
  const over = profile?.role !== "personel";
  const [f, setF] = useState({ from: "", to: "", user: "", sku: "", wh: "", type: "" });
  const [rows, setRows] = useState<any[]>([]);
  const [users, setUsers] = useState<any[]>([]);
  const [prods, setProds] = useState<any[]>([]);
  const [whs, setWhs] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.from("products").select("sku, name").order("sku").then(({ data }) => setProds(data ?? []));
    supabase.from("warehouses").select("code, name").order("code").then(({ data }) => setWhs(data ?? []));
    if (over) supabase.from("profiles").select("id, full_name").order("full_name").then(({ data }) => setUsers(data ?? []));
  }, [over]);

  useEffect(() => {
    setLoading(true);
    let q = supabase.from("v_history").select("*").order("created_at", { ascending: false }).limit(200);
    if (f.from) q = q.gte("created_at", `${f.from}T00:00:00+03:00`);
    if (f.to) q = q.lte("created_at", `${f.to}T23:59:59.999+03:00`);
    if (f.user) q = q.eq("user_id", f.user);
    if (f.sku) q = q.eq("sku", f.sku);
    if (f.wh) q = q.eq("warehouse_code", f.wh);
    if (f.type) q = q.eq("tx_type", f.type);
    q.then(({ data }) => { setRows(data ?? []); setLoading(false); });
  }, [f]);
  const set = (k: string, v: string) => setF({ ...f, [k]: v });

  return (
    <Shell title="Hareket Geçmişi">
      <h1 className="pagetitle">{over ? "Tüm stok hareketleri" : "Hareket geçmişim"}</h1>
      <p className="sub">{over ? "Her hareketin kim tarafından ve ne zaman yapıldığı gösterilir." : "Yalnızca sizin gerçekleştirdiğiniz hareketler listelenir."}</p>
      <div className="card"><div className="filters">
        <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="f1">Başlangıç tarihi</label><input id="f1" type="date" className="inp" value={f.from} onChange={(e) => set("from", e.target.value)} /></div>
        <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="f2">Bitiş tarihi</label><input id="f2" type="date" className="inp" value={f.to} onChange={(e) => set("to", e.target.value)} /></div>
        {over && <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="f3">Kullanıcı</label><select id="f3" className="inp" value={f.user} onChange={(e) => set("user", e.target.value)}><option value="">Tümü</option>{users.map((u) => <option key={u.id} value={u.id}>{u.full_name}</option>)}</select></div>}
        <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="f4">Ürün</label><select id="f4" className="inp" value={f.sku} onChange={(e) => set("sku", e.target.value)}><option value="">Tümü</option>{prods.map((p) => <option key={p.sku} value={p.sku}>{p.sku} – {p.name}</option>)}</select></div>
        <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="f5">Depo</label><select id="f5" className="inp" value={f.wh} onChange={(e) => set("wh", e.target.value)}><option value="">Tümü</option>{whs.map((w) => <option key={w.code} value={w.code}>{w.name}</option>)}</select></div>
        <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="f6">İşlem türü</label><select id="f6" className="inp" value={f.type} onChange={(e) => set("type", e.target.value)}><option value="">Tümü</option>{Object.entries(TX_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
      </div>
      <button className="btn ghost small" style={{ marginTop: 12 }} onClick={() => setF({ from: "", to: "", user: "", sku: "", wh: "", type: "" })}>Filtreleri temizle</button></div>
      {loading && <p className="muted">Yükleniyor…</p>}
      {!loading && rows.length === 0 && <div className="notice warn">Bu filtrelere uyan kayıt bulunamadı.</div>}
      <div className="card tablewrap" style={{ padding: 0 }}><table><thead><tr><th>Tarih / saat</th><th>İşlem</th><th>Neden / kayıt</th><th>Ürün</th><th>Depo / raf</th><th>Miktar</th><th>Bakiye</th><th>Kullanıcı</th><th>Açıklama</th></tr></thead>
        <tbody>{rows.map((r) => (
          <tr key={r.id}><td>{dt(r.created_at)}</td><td><span className={"pill " + (Number(r.delta) > 0 ? "in" : Number(r.delta) < 0 ? "out" : "neutral")}>{TX_LABEL[r.tx_type]}</span></td><td>{r.ref_no ? <b>{r.ref_no}</b> : r.reason_code ? <span title="Çıkış nedeni">{OUT_REASON_SHORT[r.reason_code] ?? r.reason_code}</span> : <span className="muted">—</span>}</td>
            <td><b>{r.sku}</b><div className="muted">{r.product_name}</div></td><td>{r.warehouse_name} / {r.location_code}</td>
            <td className={Number(r.delta) >= 0 ? "pos" : "neg"}>{Number(r.delta) > 0 ? "+" : ""}{num(r.delta)} {r.base_unit}</td><td>{num(r.balance_after)}</td>
            <td><b>{r.user_name ?? "Sistem"}</b></td><td className="muted">{r.note}</td></tr>))}</tbody></table></div>
    </Shell>
  );
}
