"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import Shell from "@/components/Shell";
import Icon from "@/components/Icon";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { PR_STEPS, PR_LABEL, PR_SHORT, PRIORITY_LABEL, PRIORITY_PILL, dOnly, num, saNo, money } from "@/lib/format";

const TABS: { key: string; label: string; test: (s: string) => boolean }[] = [
  { key: "all", label: "Tümü", test: () => true },
  { key: "wait", label: "Onay / teklif bekleyen", test: (s) => ["talep", "onaylandi", "tedarikci_secildi"].includes(s) },
  { key: "order", label: "Sipariş aşamasında", test: (s) => ["siparis_olusturuldu", "siparis_verildi", "teslimat_bekleniyor"].includes(s) },
  { key: "recv", label: "Mal kabul", test: (s) => s === "mal_kabul" },
  { key: "done", label: "Tamamlanan / iptal", test: (s) => ["tamamlandi", "iptal"].includes(s) },
];

export default function Purchases() {
  const { profile } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [tab, setTab] = useState("all");
  const [term, setTerm] = useState("");
  const [prio, setPrio] = useState("");
  const [loading, setLoading] = useState(true);
  useEffect(() => { supabase.from("v_purchase_requests").select("*").order("request_no", { ascending: false }).limit(300).then(({ data }) => { setRows(data ?? []); setLoading(false); }); }, []);

  const role = profile?.role;
  const t = TABS.find((x) => x.key === tab)!;
  const f = useMemo(() => rows.filter((r) => {
    if (!t.test(r.status)) return false;
    if (prio && r.priority !== prio) return false;
    const q = term.trim().toLowerCase();
    return !q || [saNo(r.request_no), r.sku, r.product_name, r.supplier_name ?? "", r.requester_name ?? ""].join(" ").toLowerCase().includes(q);
  }), [rows, t, term, prio]);
  const c = (fn: (r: any) => boolean) => rows.filter(fn).length;
  const sub = role === "personel" ? "Stok ihtiyacını bildirin (talep oluşturun) ve gelen ürünlerin mal kabulünü yapın."
    : role === "sorumlu" ? "Talepleri oluşturun veya onaylayın, mal kabul kayıtlarını kontrol edip tamamlayın."
    : role === "satin_alma" ? "Onaylanmış taleplerde tedarikçi seçin, teklifleri karşılaştırın, sipariş verin ve teslimatı takip edin."
    : "Satın alma süreçlerini izleyin (yönetici görüntüleme yetkisine sahiptir; işlem yapamaz).";

  return (
    <Shell title="Satın Alma ve Siparişler">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <div><h1 className="pagetitle">Satın alma ve siparişler</h1><p className="sub" style={{ margin: 0 }}>{sub}</p></div>
        {(role === "personel" || role === "sorumlu") && <Link className="btn small" href="/purchases/new"><Icon name="plus" />Yeni satın alma talebi</Link>}
      </div>
      <div className="kpis" style={{ marginTop: 14 }}>
        <div className="kpi amber"><div className="k">Bekleyen talepler</div><div className="v">{c((r) => ["talep", "onaylandi"].includes(r.status))}</div><div className="s">onay / tedarikçi bekliyor</div></div>
        <div className="kpi"><div className="k">Verilmiş siparişler</div><div className="v">{c((r) => ["siparis_verildi", "teslimat_bekleniyor"].includes(r.status))}</div><div className="s">tedarikçide</div></div>
        <div className="kpi"><div className="k">Teslimat bekleyen</div><div className="v">{c((r) => r.status === "teslimat_bekleniyor")}</div><div className="s">mal kabul bekliyor</div></div>
        <div className="kpi warn"><div className="k">Geciken / eksik</div><div className="v">{c((r) => r.is_late || r.is_short)}</div><div className="s">gecikmiş veya eksik teslim</div></div>
      </div>
      <div className="tabs">{TABS.map((x) => <button key={x.key} className={tab === x.key ? "on" : ""} onClick={() => setTab(x.key)}>{x.label} ({c((r) => x.test(r.status))})</button>)}</div>
      <div className="card"><div className="filters">
        <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="q">Ara (talep no, ürün, tedarikçi, talep eden)</label><input id="q" className="inp" value={term} onChange={(e) => setTerm(e.target.value)} placeholder="Örn. SA-0003, rulman" /></div>
        <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="p">Öncelik</label><select id="p" className="inp" value={prio} onChange={(e) => setPrio(e.target.value)}><option value="">Tümü</option>{Object.entries(PRIORITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
      </div></div>
      {loading && <p className="muted">Yükleniyor…</p>}
      {!loading && f.length === 0 && <div className="notice ok">Bu filtrede satın alma talebi yok.</div>}
      {f.map((r) => {
        const idx = PR_STEPS.indexOf(r.status);
        return (
          <Link key={r.id} href={`/purchases/${r.id}`} className="card" style={{ display: "block", textDecoration: "none", color: "inherit" }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <strong>{saNo(r.request_no)} · {r.sku} – {r.product_name}</strong>
              <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <span className={"pill " + PRIORITY_PILL[r.priority]}>{PRIORITY_LABEL[r.priority]}</span>
                {r.is_late && <span className="pill err">Gecikti</span>}{r.is_short && <span className="pill warn">Eksik teslim</span>}
                <span className={"pill " + (r.status === "iptal" ? "err" : r.status === "tamamlandi" ? "ok" : "neutral")}>{PR_LABEL[r.status]}</span></span></div>
            <div style={{ margin: "6px 0" }}><b>{num(r.entered_qty)} {r.entered_unit}</b>{r.entered_unit !== r.base_unit && <> ({num(r.quantity)} {r.base_unit})</>} · {r.reason}</div>
            <div className={"minibar" + (r.status === "iptal" ? " cancel" : "")} aria-hidden="true">{PR_STEPS.map((k, i) => <i key={k} className={r.status === "iptal" ? "" : i < idx || r.status === "tamamlandi" ? "on" : i === idx ? "now" : ""} />)}</div>
            <div className="muted" style={{ marginTop: 4 }}>
              {PR_SHORT[r.status]} aşamasında · Talep eden: {r.requester_name ?? "—"}{r.department ? ` (${r.department})` : ""} · Talep: {dOnly(r.requested_date)}
              {r.needed_date ? ` · İhtiyaç: ${dOnly(r.needed_date)}` : ""}{r.supplier_name ? ` · Tedarikçi: ${r.supplier_name}` : ""}
              {r.order_no ? ` · Sipariş: ${money(r.total_price)}, beklenen teslim ${dOnly(r.expected_date)}` : ""}</div>
          </Link>
        );
      })}
    </Shell>
  );
}
