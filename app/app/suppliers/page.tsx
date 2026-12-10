"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";
import Shell from "@/components/Shell";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { callRpc } from "@/lib/rpc";

const EMPTY = { id: "", name: "", contact: "", phone: "", email: "", address: "", active: true };

export default function Suppliers() {
  const { profile } = useAuth();
  const buyer = profile?.role === "satin_alma";
  const [rows, setRows] = useState<any[]>([]);
  const [term, setTerm] = useState("");
  const [f, setF] = useState(EMPTY);
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState<{ kind: string; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { const { data } = await supabase.from("suppliers").select("*").order("name"); setRows(data ?? []); }, []);
  useEffect(() => { load(); }, [load]);

  async function save(e: FormEvent) {
    e.preventDefault(); setBusy(true); setNote(null);
    const r = await callRpc("rpc_supplier_save", { p_id: f.id || null, p_name: f.name, p_contact: f.contact || null, p_phone: f.phone || null, p_email: f.email || null, p_address: f.address || null, p_active: f.active });
    setBusy(false);
    if (r.ok) { setNote({ kind: "ok", text: f.id ? "Tedarikçi bilgileri güncellendi." : "Tedarikçi eklendi." }); setF(EMPTY); setOpen(false); load(); }
    else setNote({ kind: r.uncertain ? "warn" : "err", text: r.message });
  }
  const list = rows.filter((s) => !term.trim() || [s.name, s.contact_person, s.email, s.phone].join(" ").toLowerCase().includes(term.trim().toLowerCase()));

  return (
    <Shell title="Tedarikçiler" roles={["satin_alma", "sorumlu", "yonetici"]}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div><h1 className="pagetitle">Tedarikçiler</h1><p className="sub" style={{ margin: 0 }}>{buyer ? "Tedarikçi ekleyin ve bilgilerini düzenleyin." : "Tedarikçi listesi (yalnızca görüntüleme)."}</p></div>
        {buyer && !open && <button className="btn small" onClick={() => { setF(EMPTY); setOpen(true); }}>Yeni tedarikçi</button>}
      </div>
      {note && <div className={"notice " + note.kind} role="status">{note.text}</div>}
      {buyer && open && (
        <form className="card" onSubmit={save} style={{ marginTop: 12 }}>
          <h2 style={{ marginTop: 0 }}>{f.id ? "Tedarikçiyi düzenle" : "Yeni tedarikçi"}</h2>
          <div className="filters">
            <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="sn">Firma adı<span className="req" title="Zorunlu alan" aria-label="zorunlu" /></label><input id="sn" className="inp" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
            <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="sc">Yetkili kişi</label><input id="sc" className="inp" value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} /></div>
            <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="sp">Telefon</label><input id="sp" className="inp" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
            <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="se">E-posta</label><input id="se" className="inp" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
          </div>
          <label className="lbl" htmlFor="sa">Adres</label><input id="sa" className="inp" value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
          <label style={{ display: "flex", gap: 8, alignItems: "center", minHeight: 44, marginTop: 8 }}><input type="checkbox" style={{ width: 20, height: 20 }} checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} /> Aktif tedarikçi</label>
          <div className="btnrow"><button className="btn" disabled={busy}>{busy ? "Kaydediliyor…" : "Kaydet"}</button><button type="button" className="btn ghost" onClick={() => { setOpen(false); setF(EMPTY); }}>Vazgeç</button></div>
        </form>
      )}
      <div className="card" style={{ marginTop: 12 }}><label className="lbl" style={{ marginTop: 0 }} htmlFor="ts">Ara</label><input id="ts" className="inp" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Firma, yetkili, e-posta, telefon" /></div>
      {list.length === 0 && <div className="notice warn">Tedarikçi bulunamadı.</div>}
      <div className="card tablewrap" style={{ padding: 0 }}>{list.length > 0 && <table><thead><tr><th>Firma</th><th>Yetkili</th><th>Telefon</th><th>E-posta</th><th>Adres</th><th>Durum</th>{buyer && <th />}</tr></thead>
        <tbody>{list.map((s) => (
          <tr key={s.id}><td><b>{s.name}</b></td><td>{s.contact_person ?? "—"}</td><td>{s.phone ?? "—"}</td><td>{s.email ?? "—"}</td><td className="muted">{s.address ?? "—"}</td>
            <td><span className={"pill " + (s.is_active ? "ok" : "err")}>{s.is_active ? "Aktif" : "Pasif"}</span></td>
            {buyer && <td><button className="btn ghost small" onClick={() => { setF({ id: s.id, name: s.name, contact: s.contact_person ?? "", phone: s.phone ?? "", email: s.email ?? "", address: s.address ?? "", active: s.is_active }); setOpen(true); window.scrollTo({ top: 0, behavior: "smooth" }); }}>Düzenle</button></td>}</tr>))}</tbody></table>}</div>
    </Shell>
  );
}
