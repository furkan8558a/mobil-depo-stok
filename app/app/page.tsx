"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import Shell from "@/components/Shell";
import Icon from "@/components/Icon";
import BarChart from "@/components/BarChart";
import { useAuth, ROLE_LABEL } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { TX_LABEL, TR_LABEL, PR_LABEL, PRIORITY_LABEL, num, dt, trNo, saNo, todayIst, dayLabel, dOnly } from "@/lib/format";

type D = { products: number; byUnit: any[]; byWh: any[]; daily: any[]; alerts: any[]; recent: any[]; open: any[]; cnt: any; pr: any[] };

export default function Dashboard() {
  const { profile } = useAuth();
  const [d, setD] = useState<D | null>(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    if (!profile) return;
    (async () => {
      const [p, u, w, dm, al, rc, op, ct, pr] = await Promise.all([
        supabase.from("products").select("id", { count: "exact", head: true }).eq("is_active", true),
        supabase.from("v_stock_by_unit").select("*"),
        supabase.from("v_stock_by_warehouse").select("*"),
        supabase.from("v_daily_movements").select("*").order("day"),
        supabase.from("v_alerts").select("*"),
        supabase.from("v_history").select("*").neq("tx_type", "acilis").order("created_at", { ascending: false }).limit(6),
        supabase.from("v_open_transfers").select("*").order("created_at"),
        supabase.from("v_dashboard_counts").select("*").maybeSingle(),
        supabase.from("v_purchase_requests").select("*").not("status", "in", "(tamamlandi,iptal)").order("request_no", { ascending: false }).limit(8),
      ]);
      if ([p, u, w, dm, al, rc, op, ct, pr].some((x) => x.error)) { setErr(true); return; }
      setD({ products: p.count ?? 0, byUnit: u.data ?? [], byWh: w.data ?? [], daily: dm.data ?? [], alerts: al.data ?? [], recent: rc.data ?? [], open: op.data ?? [], cnt: ct.data ?? {}, pr: pr.data ?? [] });
    })();
  }, [profile]);

  if (!profile) return <Shell title="Panel"><p className="muted">Yükleniyor…</p></Shell>;
  const role = profile.role, over = role !== "personel", buyer = role === "satin_alma";
  const today = todayIst();
  const t = d?.daily.find((x) => x.day === today);
  const crit = d?.alerts.filter((a) => a.kind === "kritik_stok") ?? [];
  const late = d?.alerts.filter((a) => a.kind === "geciken_transfer") ?? [];
  const lateOrd = d?.alerts.filter((a) => a.kind === "geciken_siparis") ?? [];
  const units = (d?.byUnit ?? []).map((x) => `${num(x.total)} ${x.unit}`).join(" · ") || "—";
  const whAdet = (d?.byWh ?? []).filter((x) => x.unit === "adet");
  const days = (d?.daily ?? []).map((x) => dayLabel(x.day));
  const c = d?.cnt ?? {};
  const v = (k: string) => (d ? Number(c[k] ?? 0) : "…");

  return (
    <Shell title="Panel">
      <h1 className="pagetitle">Hoş geldiniz, {profile.full_name.split(" ")[0]}</h1>
      <p className="sub">{ROLE_LABEL[role]} paneli{role === "personel" ? " · yalnızca yetkili olduğunuz depo ve kendi işlemleriniz" : role === "yonetici" ? " · yalnızca izleme (stok işlemi yapamazsınız)" : buyer ? " · satın alma süreçleri ve tüm depoların stoğu (salt okunur)" : ""}</p>
      {err && <div className="notice err">Veriler alınamadı. Bağlantınızı kontrol edip sayfayı yenileyin.</div>}
      {role === "personel" && (
        <div className="actions" style={{ marginBottom: 14 }}>
          <Link className="tile primary" href="/op/in"><Icon name="in" />Stok Girişi</Link>
          <Link className="tile primary" href="/op/out"><Icon name="out" />Stok Çıkışı</Link>
          <Link className="tile" href="/transfers"><Icon name="swap" />Depolar Arası Transfer</Link>
          <Link className="tile" href="/purchases"><Icon name="cart" />Satın Alma ve Siparişler</Link>
          <Link className="tile" href="/stock"><Icon name="search" />Stok Sorgula</Link>
        </div>
      )}
      {role === "sorumlu" && (
        <div className="actions" style={{ marginBottom: 14 }}>
          <Link className="tile primary" href="/transfers"><Icon name="swap" />Depolar Arası Transfer</Link>
          <Link className="tile primary" href="/purchases"><Icon name="cart" />Satın Alma ve Siparişler</Link>
          <Link className="tile" href="/count"><Icon name="count" />Sayım ve Düzeltme</Link>
          <Link className="tile" href="/alerts"><Icon name="alert" />Uyarılar</Link>
          <Link className="tile" href="/history"><Icon name="clock" />Tüm Hareketler</Link>
        </div>
      )}
      {buyer && (
        <div className="actions" style={{ marginBottom: 14 }}>
          <Link className="tile primary" href="/purchases"><Icon name="cart" />Satın Alma ve Siparişler</Link>
          <Link className="tile primary" href="/suppliers"><Icon name="truck" />Tedarikçiler</Link>
          <Link className="tile" href="/stock"><Icon name="search" />Tüm Depo Stokları</Link>
          <Link className="tile" href="/alerts"><Icon name="alert" />Uyarılar</Link>
        </div>
      )}
      {role === "yonetici" && (
        <div className="actions" style={{ marginBottom: 14 }}>
          <Link className="tile primary" href="/users"><Icon name="users" />Kullanıcı Yönetimi</Link>
          <Link className="tile" href="/reports"><Icon name="report" />Raporlar</Link>
          <Link className="tile" href="/transfers"><Icon name="swap" />Transferleri İzle</Link>
          <Link className="tile" href="/purchases"><Icon name="cart" />Satın Almayı İzle</Link>
          <Link className="tile" href="/alerts"><Icon name="alert" />Uyarılar</Link>
        </div>
      )}

      <div className="kpis">
        {!buyer && <Link href="/transfers" className="kpi amber link"><div className="k">Bekleyen transfer talepleri</div><div className="v">{v("tr_pending")}</div><div className="s">talep · onay · hazırlık</div></Link>}
        {!buyer && <Link href="/transfers" className="kpi link"><div className="k">Sevkiyattaki transferler</div><div className="v">{v("tr_shipping")}</div><div className="s">yolda</div></Link>}
        {!buyer && <Link href="/transfers" className="kpi link"><div className="k">Tamamlanan transferler</div><div className="v">{v("tr_done")}</div><div className="s">teslim alındı</div></Link>}
        <Link href="/purchases" className="kpi amber link"><div className="k">Bekleyen satın alma talepleri</div><div className="v">{v("pr_pending")}</div><div className="s">onay / tedarikçi bekliyor</div></Link>
        <Link href="/purchases" className="kpi link"><div className="k">Verilmiş siparişler</div><div className="v">{v("orders_placed")}</div><div className="s">tedarikçide</div></Link>
        <Link href="/purchases" className="kpi link"><div className="k">Teslimat bekleyen siparişler</div><div className="v">{v("orders_waiting")}</div><div className="s">mal kabul bekliyor</div></Link>
        {over && <Link href="/alerts" className="kpi warn link"><div className="k">Kritik stoktaki ürünler</div><div className="v">{v("critical")}</div><div className="s">seviye altı / eşit</div></Link>}
        <div className="kpi"><div className="k">Toplam ürün</div><div className="v">{d ? d.products : "…"}</div><div className="s">tanımlı aktif ürün</div></div>
        <div className="kpi"><div className="k">Toplam stok miktarı</div><div className="v" style={{ fontSize: 20 }}>{d ? units : "…"}</div><div className="s">birim bazında{role === "personel" ? " (deponuz)" : ""}</div></div>
        {!buyer && <div className="kpi"><div className="k">{role === "personel" ? "Bugünkü girişlerim" : "Günlük stok girişi"}</div><div className="v">{d ? t?.in_count ?? 0 : "…"}</div><div className="s">işlem · bugün</div></div>}
        {!buyer && <div className="kpi"><div className="k">{role === "personel" ? "Bugünkü çıkışlarım" : "Günlük stok çıkışı"}</div><div className="v">{d ? t?.out_count ?? 0 : "…"}</div><div className="s">işlem · bugün</div></div>}
        {role !== "personel" && !buyer && <div className="kpi warn"><div className="k">Geciken transfer</div><div className="v">{d ? late.length : "…"}</div><div className="s">24 saatten uzun</div></div>}
        {over && <div className="kpi warn"><div className="k">Geciken sipariş</div><div className="v">{d ? lateOrd.length : "…"}</div><div className="s">beklenen teslim geçti</div></div>}
      </div>

      <div className="two">
        <div className="card"><h2 style={{ marginTop: 0 }}>Depo bazında stok (adet)</h2>
          <BarChart labels={whAdet.map((x) => x.warehouse_name)} series={[{ name: "Adet", color: "#1d4ed8" }]} values={whAdet.map((x) => [Number(x.total)])} /></div>
        {!buyer ? (
          <div className="card"><h2 style={{ marginTop: 0 }}>Son 7 gün: giriş / çıkış işlemleri</h2>
            <BarChart labels={days} series={[{ name: "Giriş", color: "#047857" }, { name: "Çıkış", color: "#b91c1c" }]} values={(d?.daily ?? []).map((x) => [Number(x.in_count), Number(x.out_count)])} empty="Son 7 günde giriş/çıkış işlemi yok." /></div>
        ) : (
          <div className="card"><h2 style={{ marginTop: 0 }}>Geciken siparişler</h2>
            {lateOrd.length === 0 ? <div className="notice ok">Geciken sipariş yok.</div> :
              <div className="tablewrap"><table><tbody>{lateOrd.map((x, i) => <tr key={i}><td><b>{x.title}</b><div className="muted">{x.detail}</div></td></tr>)}</tbody></table></div>}</div>
        )}
      </div>

      {over && (
        <div className="two">
          <div className="card"><h2 style={{ marginTop: 0 }}>Kritik stok seviyesindeki ürünler</h2>
            {crit.length === 0 ? <div className="notice ok">Kritik seviyede ürün yok.</div> :
              <div className="tablewrap"><table><tbody>{crit.map((x, i) => <tr key={i}><td><b>{x.title}</b></td><td className="neg">{x.detail}</td></tr>)}</tbody></table></div>}</div>
          {!buyer ? (
            <div className="card"><h2 style={{ marginTop: 0 }}>Geciken transferler (24 saat+)</h2>
              {late.length === 0 ? <div className="notice ok">Geciken transfer yok.</div> :
                <div className="tablewrap"><table><tbody>{late.map((x, i) => <tr key={i}><td><b>{x.title}</b><div className="muted">{x.detail}</div></td><td className="neg">{dt(x.at)}</td></tr>)}</tbody></table></div>}</div>
          ) : (
            <div className="card"><h2 style={{ marginTop: 0 }}>Onaylanmış, tedarik bekleyen talepler</h2>
              {(d?.pr.filter((x) => x.status === "onaylandi").length ?? 0) === 0 ? <div className="notice ok">Teklif bekleyen onaylı talep yok.</div> :
                <div className="tablewrap"><table><tbody>{d!.pr.filter((x) => x.status === "onaylandi").map((x) => <tr key={x.id}><td><Link href={`/purchases/${x.id}`}><b>{saNo(x.request_no)}</b></Link> · {x.sku}<div className="muted">{num(x.quantity)} {x.base_unit} · {PRIORITY_LABEL[x.priority]}</div></td><td>{dOnly(x.needed_date)}</td></tr>)}</tbody></table></div>}</div>
          )}
        </div>
      )}

      {!buyer && (
        <div className="card"><h2 style={{ marginTop: 0 }}>{role === "personel" ? "Açık transferlerim" : "Açık transferler"}</h2>
          {(d?.open.length ?? 0) === 0 ? <p className="muted">Açık transfer yok.</p> :
            <div className="tablewrap"><table><thead><tr><th>No</th><th>Ürün</th><th>Miktar</th><th>Kaynak → Hedef</th><th>Aşama</th><th>Talep eden</th></tr></thead>
              <tbody>{d!.open.map((x) => <tr key={x.id}><td><b>{trNo(x.transfer_no)}</b></td><td>{x.sku}</td><td>{num(x.quantity)} {x.base_unit}</td><td>{x.from_warehouse_name} → {x.to_warehouse_name}</td><td><span className={"pill " + (x.is_overdue ? "err" : "neutral")}>{TR_LABEL[x.status]}</span></td><td>{x.started_by}</td></tr>)}</tbody></table></div>}
          <Link className="btn ghost small" style={{ marginTop: 12 }} href="/transfers">Transferlere git</Link></div>
      )}

      {(d?.pr.length ?? 0) > 0 && (
        <div className="card"><h2 style={{ marginTop: 0 }}>Açık satın alma talepleri</h2>
          <div className="tablewrap"><table><thead><tr><th>No</th><th>Ürün</th><th>Miktar</th><th>Öncelik</th><th>Aşama</th><th>Talep eden</th></tr></thead>
            <tbody>{d!.pr.map((x) => <tr key={x.id}><td><Link href={`/purchases/${x.id}`}><b>{saNo(x.request_no)}</b></Link></td><td>{x.sku}</td><td>{num(x.quantity)} {x.base_unit}</td><td>{PRIORITY_LABEL[x.priority]}</td><td><span className={"pill " + (x.is_late ? "err" : "neutral")}>{PR_LABEL[x.status]}</span></td><td>{x.requester_name}</td></tr>)}</tbody></table></div>
          <Link className="btn ghost small" style={{ marginTop: 12 }} href="/purchases">Satın alma ve siparişlere git</Link></div>
      )}

      {!buyer && (
        <div className="card"><h2 style={{ marginTop: 0 }}>{role === "personel" ? "Son işlemlerim" : "Son gerçekleştirilen işlemler"}</h2>
          {(d?.recent.length ?? 0) === 0 ? <p className="muted">Henüz işlem yok.</p> :
            <div className="tablewrap"><table><thead><tr><th>Tür</th><th>Ürün</th><th>Raf</th><th>Miktar</th><th>Kullanıcı</th><th>Zaman</th></tr></thead>
              <tbody>{d!.recent.map((r) => <tr key={r.id}><td>{TX_LABEL[r.tx_type]}{r.ref_no ? <div className="muted">{r.ref_no}</div> : null}</td><td>{r.sku}</td><td>{r.warehouse_code}/{r.location_code}</td>
                <td className={Number(r.delta) >= 0 ? "pos" : "neg"}>{Number(r.delta) > 0 ? "+" : ""}{num(r.delta)} {r.base_unit}</td><td>{r.user_name}</td><td>{dt(r.created_at)}</td></tr>)}</tbody></table></div>}
        </div>
      )}
    </Shell>
  );
}
