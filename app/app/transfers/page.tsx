"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import Shell from "@/components/Shell";
import Stepper, { StepEvent } from "@/components/Stepper";
import Icon from "@/components/Icon";
import ReceivePanel from "@/components/ReceivePanel";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { callRpc } from "@/lib/rpc";
import { TR_STEPS, TR_LABEL, TR_SHORT, TR_REASON, dOnly, dt, num, trNo } from "@/lib/format";

type Note = { kind: string; text: string } | null;

export default function Transfers() {
  const { profile } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [events, setEvents] = useState<Record<string, StepEvent[]>>({});
  const [transit, setTransit] = useState<any[]>([]);
  const [status, setStatus] = useState("");
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [note, setNote] = useState<Note>(null);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [rcvId, setRcvId] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    const [t, tr] = await Promise.all([
      supabase.from("v_transfers_all").select("*").order("transfer_no", { ascending: false }).limit(200),
      supabase.from("v_transit_stock").select("*").order("sku"),
    ]);
    const list = t.data ?? [];
    setRows(list); setTransit(tr.data ?? []); setLoading(false);
    if (list.length) {
      const { data: ev } = await supabase.from("v_transfer_events").select("transfer_id, seq, status, at, user_name").in("transfer_id", list.map((x: any) => x.id)).order("seq");
      const m: Record<string, StepEvent[]> = {};
      (ev ?? []).forEach((e: any) => (m[e.transfer_id] ??= []).push(e));
      setEvents(m);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  async function act(id: string, fn: string, args: Record<string, unknown>, ok: string) {
    setBusyId(id); setNote(null);
    const r = await callRpc(fn, args);
    setBusyId(null);
    if (r.ok) { setCancelId(null); setReason(""); setRcvId(null); }
    setNote(r.ok ? { kind: "ok", text: r.duplicate ? "Bu işlem daha önce yapılmıştı; tekrar uygulanmadı (stok bir kez güncellenir)." : ok } : { kind: r.uncertain ? "warn" : "err", text: r.message });
    load();
  }

  const role = profile?.role;
  const f = useMemo(() => rows.filter((r) => {
    if (status === "acik" ? ["teslim_alindi", "iptal"].includes(r.status) : status && r.status !== status) return false;
    const t = term.trim().toLowerCase();
    return !t || [trNo(r.transfer_no), r.sku, r.product_name, r.from_warehouse_name, r.to_warehouse_name].join(" ").toLowerCase().includes(t);
  }), [rows, status, term]);
  const cnt = (...s: string[]) => rows.filter((r) => s.includes(r.status)).length;
  const sub = role === "personel" ? "Talep oluşturun; kendi deponuzu ilgilendiren transferleri hazırlayın, sevk edin veya teslim alın."
    : role === "sorumlu" ? "Talepleri onaylayın, süreci izleyin; gerekçe yazarak iptal edebilirsiniz." : "Transferleri izleyin (yönetici görüntüleme yetkisine sahiptir; işlem yapamaz).";

  return (
    <Shell title="Depolar Arası Transfer" roles={["personel", "sorumlu", "yonetici"]}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div><h1 className="pagetitle">Depolar arası transfer</h1><p className="sub" style={{ margin: 0 }}>{sub}</p></div>
        {(role === "personel" || role === "sorumlu") && <Link className="btn small" href="/transfers/new"><Icon name="plus" />Yeni transfer talebi</Link>}
      </div>
      <div className="kpis" style={{ marginTop: 14 }}>
        <button className="kpi amber" style={{ textAlign: "left", cursor: "pointer" }} onClick={() => setStatus("acik")}><div className="k">Bekleyen talepler</div><div className="v">{cnt("talep", "onaylandi", "hazirlaniyor")}</div><div className="s">talep · onay · hazırlık</div></button>
        <button className="kpi" style={{ textAlign: "left", cursor: "pointer" }} onClick={() => setStatus("sevkiyatta")}><div className="k">Sevkiyattaki transferler</div><div className="v">{cnt("sevkiyatta")}</div><div className="s">yolda; stok transferde</div></button>
        <button className="kpi" style={{ textAlign: "left", cursor: "pointer" }} onClick={() => setStatus("teslim_alindi")}><div className="k">Tamamlanan transferler</div><div className="v">{cnt("teslim_alindi")}</div><div className="s">teslim alındı</div></button>
      </div>
      {transit.length > 0 && (
        <div className="card"><h2 style={{ marginTop: 0 }}>Transferdeki stok</h2>
          <p className="muted" style={{ marginTop: 0 }}>Kaynak depodan çıkmış, hedef depoya henüz girmemiş ürünler. Bu miktar hiçbir depoda sayılmaz.</p>
          <div className="tablewrap"><table><thead><tr><th>Ürün</th><th>Transferdeki miktar</th><th>Transfer sayısı</th></tr></thead>
            <tbody>{transit.map((x) => <tr key={x.product_id}><td><b>{x.sku}</b> – {x.product_name}</td><td><b>{num(x.qty)}</b> {x.base_unit}</td><td>{x.transfer_count}</td></tr>)}</tbody></table></div></div>
      )}
      <div className="card"><div className="filters">
        <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="q">Ara (no, ürün, depo)</label><input id="q" className="inp" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Örn. TR-0003, rulman" /></div>
        <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="st">Durum</label>
          <select id="st" className="inp" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Tümü</option><option value="acik">Açık (tamamlanmamış)</option>
            {[...TR_STEPS, "iptal"].map((k) => <option key={k} value={k}>{TR_LABEL[k]}</option>)}</select></div>
      </div>{(status || term) && <button className="btn ghost small" style={{ marginTop: 12 }} onClick={() => { setStatus(""); setTerm(""); }}>Filtreleri temizle</button>}</div>
      {note && <div className={"notice " + note.kind} role="status">{note.text}</div>}
      {loading && <p className="muted">Yükleniyor…</p>}
      {!loading && f.length === 0 && <div className="notice ok">Gösterilecek transfer yok.</div>}
      {f.map((t) => {
        const ev = events[t.id] ?? [];
        const cancelled = t.status === "iptal";
        const idx = TR_STEPS.indexOf(t.status);
        const mine = (wh: string) => role === "personel" && profile?.warehouseIds.includes(wh);
        const srcOk = mine(t.from_warehouse_id), dstOk = mine(t.to_warehouse_id);
        const isOpen = open === t.id;
        const busy = busyId === t.id;
        return (
          <div className="card" key={t.id}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <strong>{trNo(t.transfer_no)} · {t.sku} – {t.product_name}</strong>
              <span className={"pill " + (cancelled ? "err" : t.status === "teslim_alindi" ? "ok" : t.is_overdue ? "err" : "neutral")}>{TR_LABEL[t.status]}{t.is_overdue ? " · 24 sa+" : ""}</span></div>
            <div style={{ margin: "6px 0" }}><b>{num(t.quantity)} {t.base_unit}</b> · {t.from_warehouse_name} / {t.from_code} → {t.to_warehouse_name} / {t.to_code}</div>
            <div className={"minibar" + (cancelled ? " cancel" : "")} aria-hidden="true">{TR_STEPS.map((k, i) => <i key={k} className={cancelled ? (ev.some((e) => e.status === k) ? "on" : "") : i < idx || t.status === "teslim_alindi" ? "on" : i === idx ? "now" : ""} />)}</div>
            <div className="muted" style={{ marginTop: 4 }}>{TR_SHORT[t.status]} aşamasında · Oluşturulma: {dt(t.created_at)} · Talep eden: {t.started_by ?? "—"}</div>
            {t.is_overdue && <div className="notice warn">24 saatten uzun süredir tamamlanmadı. {role === "sorumlu" ? "Takip edin veya gerekçeyle iptal edin." : "İlgili depoyla görüşün."}</div>}
            <div className="btnrow">
              {role === "sorumlu" && t.status === "talep" && <button className="btn" disabled={busy} onClick={() => act(t.id, "rpc_transfer_approve", { p_id: t.id }, "Talep onaylandı. Stok henüz değişmedi.")}>Onayla</button>}
              {srcOk && t.status === "onaylandi" && <button className="btn" disabled={busy} onClick={() => act(t.id, "rpc_transfer_prepare", { p_id: t.id }, "Hazırlık başladı. Stok henüz değişmedi.")}>Hazırlamaya Başla</button>}
              {srcOk && t.status === "hazirlaniyor" && <button className="btn" disabled={busy} onClick={() => act(t.id, "rpc_transfer_ship", { p_id: t.id }, "Sevkiyata çıktı; kaynak depo stoğu azaldı, ürün “Transferdeki stok”ta.")}>Sevkiyata Çıkar</button>}
              {dstOk && t.status === "sevkiyatta" && rcvId !== t.id && <button className="btn" disabled={busy} onClick={() => setRcvId(t.id)}>Teslim Alındı…</button>}
              <button className="btn ghost" onClick={() => setOpen(isOpen ? null : t.id)}>{isOpen ? "Detayı gizle" : "Detay ve aşamalar"}</button>
              {role === "sorumlu" && !["teslim_alindi", "iptal"].includes(t.status) && cancelId !== t.id && <button className="btn ghost" onClick={() => { setCancelId(t.id); setReason(""); }}>İptal et…</button>}
            </div>
            {rcvId === t.id && dstOk && t.status === "sevkiyatta" && (
              <ReceivePanel warehouseId={t.to_warehouse_id} plannedCode={t.to_code} busy={busy} onCancel={() => setRcvId(null)}
                onConfirm={(loc) => act(t.id, "rpc_transfer_receive", { p_transfer_id: t.id, p_location: loc }, "Teslim alındı; ürün seçilen rafa eklendi.")} />
            )}
            {cancelId === t.id && (
              <div>
                <label className="lbl" htmlFor={"r" + t.id}>İptal gerekçesi (zorunlu){t.status === "sevkiyatta" ? " — ürün kaynak rafa iade edilir" : ""}</label>
                <input id={"r" + t.id} className="inp" value={reason} onChange={(e) => setReason(e.target.value)} />
                <div className="btnrow"><button className="btn danger" disabled={busy} onClick={() => act(t.id, "rpc_transfer_cancel", { p_transfer_id: t.id, p_reason: reason }, "Transfer iptal edildi.")}>İptal et</button>
                  <button className="btn ghost" onClick={() => setCancelId(null)}>Vazgeç</button></div>
              </div>
            )}
            {isOpen && (
              <div style={{ marginTop: 12 }}>
                <Stepper steps={TR_STEPS} labels={TR_LABEL} current={t.status} events={ev} cancelled={cancelled} />
                <div className="tablewrap"><table><tbody>
                  <tr><td className="muted">Transfer nedeni</td><td>{TR_REASON[t.reason] ?? t.reason}</td><td className="muted">Talep tarihi</td><td>{dOnly(t.requested_date)}</td></tr>
                  <tr><td className="muted">Açıklama</td><td colSpan={3}>{t.note || "—"}</td></tr>
                  {cancelled && <tr><td className="muted">İptal gerekçesi</td><td colSpan={3}>{t.cancel_reason}</td></tr>}
                  {t.status === "teslim_alindi" && <tr><td className="muted">Teslim alan</td><td>{t.received_by_name}</td><td className="muted">Teslim tarihi</td><td>{dt(t.received_at)}</td></tr>}
                  {t.status === "teslim_alindi" && <tr><td className="muted">Teslim edilen raf</td><td colSpan={3}>{t.to_warehouse_name} / {t.received_code ?? t.to_code}{t.received_code && t.received_code !== t.to_code ? ` (talepteki raf: ${t.to_code})` : ""}</td></tr>}
                </tbody></table></div>
              </div>
            )}
          </div>
        );
      })}
    </Shell>
  );
}
