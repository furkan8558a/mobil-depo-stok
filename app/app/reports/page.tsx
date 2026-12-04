"use client";
import { useEffect, useState } from "react";
import Shell from "@/components/Shell";
import BarChart from "@/components/BarChart";
import { supabase } from "@/lib/supabase";
import { TX_LABEL, TR_LABEL, PR_LABEL, PRIORITY_LABEL, num, dt, trNo, saNo, money } from "@/lib/format";

export default function Reports() {
  const [d, setD] = useState<any>(null);
  useEffect(() => {
    (async () => {
      const [w, u, bu, cr, tr, pr] = await Promise.all([
        supabase.from("v_stock_by_warehouse").select("*").order("warehouse_code"), supabase.from("v_stock_by_unit").select("*"),
        supabase.from("v_report_by_user").select("*"), supabase.from("v_alerts").select("*").eq("kind", "kritik_stok"),
        supabase.from("v_transfers_all").select("*").order("transfer_no", { ascending: false }).limit(10),
        supabase.from("v_purchase_requests").select("*").order("request_no", { ascending: false }).limit(12),
      ]);
      setD({ w: w.data ?? [], u: u.data ?? [], bu: bu.data ?? [], cr: cr.data ?? [], tr: tr.data ?? [], pr: pr.data ?? [] });
    })();
  }, []);
  const types = ["giris", "cikis", "transfer_cikis", "transfer_giris", "transfer_iade", "sayim_duzeltme", "mal_kabul"];
  const users = Array.from(new Set((d?.bu ?? []).map((x: any) => x.user_name))) as string[];
  const cnt = (u: string, t: string) => (d?.bu ?? []).filter((x: any) => x.user_name === u && x.tx_type === t).reduce((a: number, x: any) => a + Number(x.op_count), 0);
  const adet = (d?.w ?? []).filter((x: any) => x.unit === "adet");
  return (
    <Shell title="Raporlar" roles={["yonetici"]}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
        <h1 className="pagetitle">Yönetici raporları</h1><button className="btn small noprint" onClick={() => window.print()}>Yazdır / PDF</button></div>
      <p className="sub">Tüm veriler gerçek veritabanından anlık alınır. Hareket sayıları son 30 günü kapsar.</p>
      {!d ? <p className="muted">Yükleniyor…</p> : (
        <>
          <div className="two">
            <div className="card"><h2 style={{ marginTop: 0 }}>Birim bazında toplam stok</h2>
              <div className="tablewrap"><table><thead><tr><th>Birim</th><th>Toplam</th><th>Ürün kalemi</th></tr></thead><tbody>{d.u.map((x: any) => <tr key={x.unit}><td>{x.unit}</td><td><b>{num(x.total)}</b></td><td>{x.item_count}</td></tr>)}</tbody></table></div></div>
            <div className="card"><h2 style={{ marginTop: 0 }}>Depo bazında stok (adet)</h2>
              <BarChart labels={adet.map((x: any) => x.warehouse_name)} series={[{ name: "Adet", color: "#1d4ed8" }]} values={adet.map((x: any) => [Number(x.total)])} /></div>
          </div>
          <div className="card"><h2 style={{ marginTop: 0 }}>Depo ve birim detayı</h2>
            <div className="tablewrap"><table><thead><tr><th>Depo</th><th>Birim</th><th>Toplam</th></tr></thead><tbody>{d.w.map((x: any, i: number) => <tr key={i}><td>{x.warehouse_name}</td><td>{x.unit}</td><td><b>{num(x.total)}</b></td></tr>)}</tbody></table></div></div>
          <div className="card"><h2 style={{ marginTop: 0 }}>Kullanıcı bazında işlem sayıları (son 30 gün)</h2>
            <div className="tablewrap"><table><thead><tr><th>Kullanıcı</th>{types.map((t) => <th key={t}>{TX_LABEL[t]}</th>)}</tr></thead>
              <tbody>{users.map((u) => <tr key={u}><td><b>{u}</b></td>{types.map((t) => <td key={t}>{cnt(u, t) || "—"}</td>)}</tr>)}</tbody></table></div></div>
          <div className="two">
            <div className="card"><h2 style={{ marginTop: 0 }}>Kritik stok</h2>{d.cr.length === 0 ? <div className="notice ok">Kritik seviyede ürün yok.</div> :
              <div className="tablewrap"><table><tbody>{d.cr.map((c: any, i: number) => <tr key={i}><td><b>{c.title}</b></td><td className="neg">{c.detail}</td></tr>)}</tbody></table></div>}</div>
            <div className="card"><h2 style={{ marginTop: 0 }}>Son transferler</h2>
              <div className="tablewrap"><table><tbody>{d.tr.map((t: any) => <tr key={t.id}><td><b>{trNo(t.transfer_no)}</b> {t.sku}</td><td>{TR_LABEL[t.status]}{t.is_overdue ? " (24 sa+)" : ""}</td><td className="muted">{dt(t.created_at)}</td></tr>)}</tbody></table></div></div>
          </div>
          <div className="card"><h2 style={{ marginTop: 0 }}>Son satın alma talepleri</h2>
            <div className="tablewrap"><table><thead><tr><th>No</th><th>Ürün</th><th>Öncelik</th><th>Aşama</th><th>Tedarikçi</th><th>Sipariş tutarı</th></tr></thead>
              <tbody>{d.pr.map((x: any) => <tr key={x.id}><td><b>{saNo(x.request_no)}</b></td><td>{x.sku}</td><td>{PRIORITY_LABEL[x.priority]}</td><td>{PR_LABEL[x.status]}{x.is_late ? " (gecikti)" : ""}{x.is_short ? " (eksik teslim)" : ""}</td><td>{x.supplier_name ?? "—"}</td><td>{x.total_price ? money(x.total_price) : "—"}</td></tr>)}</tbody></table></div></div>
        </>
      )}
    </Shell>
  );
}
