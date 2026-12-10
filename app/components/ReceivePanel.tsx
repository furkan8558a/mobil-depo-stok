"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

type L = { id: string; code: string; description: string | null };

// Teslim alırken raf seçimi: yalnız transferin hedef deposundaki aktif raflar; talepteki hedef raf önceden seçili gelir.
export default function ReceivePanel({ warehouseId, plannedCode, busy, onConfirm, onCancel }: {
  warehouseId: string; plannedCode: string; busy: boolean; onConfirm: (locationId: string) => void; onCancel: () => void }) {
  const [locs, setLocs] = useState<L[]>([]);
  const [sel, setSel] = useState("");
  useEffect(() => {
    supabase.from("locations").select("id, code, description").eq("warehouse_id", warehouseId).eq("is_active", true).order("code")
      .then(({ data }) => { const l = (data as any as L[]) ?? []; setLocs(l); setSel(l.find((x) => x.code === plannedCode)?.id ?? ""); });
  }, [warehouseId, plannedCode]);
  return (
    <div style={{ marginTop: 10 }}>
      <label className="lbl" htmlFor={"rv" + warehouseId}>Teslim edilen raf<span className="req" title="Zorunlu alan" aria-label="zorunlu" /></label>
      <select id={"rv" + warehouseId} className="inp" value={sel} onChange={(e) => setSel(e.target.value)}>
        <option value="">Raf seçin…</option>
        {locs.map((l) => <option key={l.id} value={l.id}>{l.code}{l.description ? " – " + l.description : ""}{l.code === plannedCode ? " (talepteki raf)" : ""}</option>)}
      </select>
      <div className="btnrow">
        <button className="btn" disabled={busy || !sel} onClick={() => onConfirm(sel)}>Teslim aldım, stoğa ekle</button>
        <button className="btn ghost" disabled={busy} onClick={onCancel}>Vazgeç</button>
      </div>
    </div>
  );
}
