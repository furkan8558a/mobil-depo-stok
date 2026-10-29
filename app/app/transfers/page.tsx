"use client";
import { useCallback, useEffect, useState } from "react";
import Shell from "@/components/Shell";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { callRpc } from "@/lib/rpc";

export default function Transfers() {
  const { profile } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [note, setNote] = useState<{ kind: string; text: string } | null>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data } = await supabase.from("v_open_transfers").select("*").order("created_at");
    setRows(data ?? []);
  }, []);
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

  return (
    <Shell title="Transferler">
      <h1>Yoldaki transferler</h1>
      {note && <div className={"notice " + note.kind} role="status">{note.text}</div>}
      {rows.length === 0 && <div className="notice ok">Teslim bekleyen transfer yok.</div>}
      {rows.map((t) => (
        <div className="card" key={t.id}>
          <strong>{t.sku}</strong> – {t.product_name}
          <div><strong>{Number(t.quantity)} {t.base_unit}</strong> · {t.from_warehouse}/{t.from_code} → {t.to_warehouse}/{t.to_code}</div>
          <div className="muted">Başlatma: {new Date(t.created_at).toLocaleString("tr-TR")}</div>
          {t.is_overdue && <div className="notice warn">24 saatten uzun süredir yolda. Hedef depoyla görüşün veya iptal edin.</div>}
          <button className="btn" disabled={busyId === t.id} onClick={() => receive(t.id)}>Teslim al</button>
          {profile?.role === "sorumlu" && (cancelId === t.id ? (
            <>
              <label className="lbl" htmlFor={"r" + t.id}>İptal gerekçesi</label>
              <input id={"r" + t.id} className="inp" value={reason} onChange={(e) => setReason(e.target.value)} />
              <button className="btn danger" disabled={busyId === t.id} onClick={() => cancel(t.id)}>İptal et ve kaynak rafa iade et</button>
            </>
          ) : <button className="btn ghost" onClick={() => { setCancelId(t.id); setReason(""); }}>İptal et…</button>)}
        </div>
      ))}
    </Shell>
  );
}
