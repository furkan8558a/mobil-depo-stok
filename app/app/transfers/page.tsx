"use client";
import { useCallback, useEffect, useState } from "react";
import Shell from "@/components/Shell";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { callRpc } from "@/lib/rpc";
import { STATUS_LABEL, dt, num, trNo } from "@/lib/format";

export default function Transfers() {
  const { profile } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [status, setStatus] = useState("");
  const [note, setNote] = useState<{ kind: string; text: string } | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    let q = supabase.from("v_transfers_all").select("*").order("transfer_no", { ascending: false }).limit(100);
    if (status) q = q.eq("status", status);
    const { data } = await q; setRows(data ?? []);
  }, [status]);
  useEffect(() => { load(); }, [load]);

  async function receive(id: string) {
    setBusyId(id); setNote(null);
    const r = await callRpc("rpc_transfer_receive", { p_transfer_id: id });
    setBusyId(null);
    setNote(r.ok ? { kind: "ok", text: r.duplicate ? "Bu transfer zaten teslim alınmıştı." : "Teslim alındı; hedef raf stoğuna eklendi." } : { kind: r.uncertain ? "warn" : "err", text: r.message });
    load();
  }
  async function cancel(id: string) {
    setBusyId(id); setNote(null);
    const r = await callRpc("rpc_transfer_cancel", { p_transfer_id: id, p_reason: reason });
    setBusyId(null);
    if (r.ok) { setCancelId(null); setReason(""); }
    setNote(r.ok ? { kind: "ok", text: "Transfer iptal edildi; ürün kaynak rafa iade edildi." } : { kind: r.uncertain ? "warn" : "err", text: r.message });
    load();
  }
  const role = profile?.role;
  const pill = (r: any) => r.status === "yolda" ? (r.is_overdue ? "err" : "warn") : r.status === "teslim_alindi" ? "ok" : "neutral";

  return (
    <Shell title="Transferler">
      <h1 className="pagetitle">Depolar arası transferler</h1>
      <p className="sub">{role === "personel" ? "Deponuza gelen transferleri teslim alın." : role === "sorumlu" ? "Yoldaki transferleri takip edin; gerekçe yazarak iptal edebilirsiniz." : "Transferleri izleyin (yönetici görüntüleme yetkisine sahiptir)."}</p>
      <div className="card"><label className="lbl" htmlFor="st" style={{ marginTop: 0 }}>Durum</label>
        <select id="st" className="inp" value={status} onChange={(e) => setStatus(e.target.value)} style={{ maxWidth: 260 }}>
          <option value="">Tümü</option><option value="yolda">Yolda</option><option value="teslim_alindi">Teslim alındı</option><option value="iptal">İptal edildi</option></select></div>
      {note && <div className={"notice " + note.kind} role="status">{note.text}</div>}
      {rows.length === 0 && <div className="notice ok">Gösterilecek transfer yok.</div>}
      {rows.map((t) => {
        const canReceive = role === "personel" && t.status === "yolda" && profile?.warehouseIds.includes(t.to_warehouse_id);
        return (
          <div className="card" key={t.id}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <strong>{trNo(t.transfer_no)} · {t.sku} – {t.product_name}</strong><span className={"pill " + pill(t)}>{STATUS_LABEL[t.status]}{t.is_overdue ? " · 24 sa+" : ""}</span></div>
            <div style={{ margin: "6px 0" }}><b>{num(t.quantity)} {t.base_unit}</b> · {t.from_warehouse_name} / {t.from_code} → {t.to_warehouse_name} / {t.to_code}</div>
            <div className="tablewrap"><table><tbody>
              <tr><td className="muted">Oluşturulma</td><td>{dt(t.created_at)}</td><td className="muted">Başlatan</td><td>{t.started_by ?? "—"}</td></tr>
              <tr><td className="muted">Teslim / iptal tarihi</td><td>{dt(t.received_at)}</td><td className="muted">{t.status === "iptal" ? "İptal eden" : "Teslim alan"}</td><td>{t.received_by_name ?? "—"}</td></tr>
              {t.cancel_reason && <tr><td className="muted">İptal gerekçesi</td><td colSpan={3}>{t.cancel_reason}</td></tr>}
            </tbody></table></div>
            {t.is_overdue && <div className="notice warn">24 saatten uzun süredir yolda. Hedef depoyla görüşün{role === "sorumlu" ? " veya iptal edin" : ""}.</div>}
            {canReceive && <button className="btn" disabled={busyId === t.id} onClick={() => receive(t.id)}>Teslim al</button>}
            {role === "sorumlu" && t.status === "yolda" && (cancelId === t.id ? (
              <>
                <label className="lbl" htmlFor={"r" + t.id}>İptal gerekçesi (zorunlu)</label>
                <input id={"r" + t.id} className="inp" value={reason} onChange={(e) => setReason(e.target.value)} />
                <button className="btn danger" disabled={busyId === t.id} onClick={() => cancel(t.id)}>İptal et ve kaynak rafa iade et</button>
              </>
            ) : <button className="btn ghost small" style={{ marginTop: 12 }} onClick={() => { setCancelId(t.id); setReason(""); }}>Transferi iptal et…</button>)}
          </div>
        );
      })}
    </Shell>
  );
}
