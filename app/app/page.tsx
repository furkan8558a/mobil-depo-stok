"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import Shell from "@/components/Shell";
import Icon from "@/components/Icon";
import BarChart from "@/components/BarChart";
import { useAuth, ROLE_LABEL } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import { TX_LABEL, num, dt, trNo, todayIst, dayLabel } from "@/lib/format";

type D = { products: number; byUnit: any[]; byWh: any[]; daily: any[]; alerts: any[]; recent: any[]; open: any[] };

export default function Dashboard() {
  const { profile } = useAuth();
  const [d, setD] = useState<D | null>(null);
  const [err, setErr] = useState(false);

  useEffect(() => {
    if (!profile) return;
    (async () => {
      const [p, u, w, dm, al, rc, op] = await Promise.all([
        supabase.from("products").select("id", { count: "exact", head: true }).eq("is_active", true),
        supabase.from("v_stock_by_unit").select("*"),
        supabase.from("v_stock_by_warehouse").select("*"),
        supabase.from("v_daily_movements").select("*").order("day"),
        supabase.from("v_alerts").select("*"),
        supabase.from("v_history").select("*").neq("tx_type", "acilis").order("created_at", { ascending: false }).limit(6),
        supabase.from("v_open_transfers").select("*").order("created_at"),
      ]);
      if ([p, u, w, dm, al, rc, op].some((x) => x.error)) { setErr(true); return; }
      setD({ products: p.count ?? 0, byUnit: u.data ?? [], byWh: w.data ?? [], daily: dm.data ?? [], alerts: al.data ?? [], recent: rc.data ?? [], open: op.data ?? [] });
    })();
  }, [profile]);

  if (!profile) return <Shell title="Panel"><p className="muted">Yükleniyor…</p></Shell>;
  const role = profile.role, over = role !== "personel";
  const today = todayIst();
  const t = d?.daily.find((x) => x.day === today);
  const crit = d?.alerts.filter((a) => a.kind === "kritik_stok") ?? [];
  const late = d?.alerts.filter((a) => a.kind === "geciken_transfer") ?? [];
  const units = (d?.byUnit ?? []).map((x) => `${num(x.total)} ${x.unit}`).join(" · ") || "—";
  const whAdet = (d?.byWh ?? []).filter((x) => x.unit === "adet");
  const days = (d?.daily ?? []).map((x) => dayLabel(x.day));

  return (
    <Shell title="Panel">
      <h1 className="pagetitle">Hoş geldiniz, {profile.full_name.split(" ")[0]}</h1>
      <p className="sub">{ROLE_LABEL[role]} paneli{role === "personel" ? " · yalnızca yetkili olduğunuz depo ve kendi işlemleriniz" : role === "yonetici" ? " · yalnızca izleme (stok işlemi yapamazsınız)" : ""}</p>
      {err && <div className="notice err">Veriler alınamadı. Bağlantınızı kontrol edip sayfayı yenileyin.</div>}
      {role === "personel" && (
        <div className="actions" style={{ marginBottom: 14 }}>
          <Link className="tile main" href="/op/in"><Icon name="in" />Stok Girişi</Link>
          <Link className="tile main" href="/op/out"><Icon name="out" />Stok Çıkışı</Link>
          <Link className="tile" href="/op/transfer"><Icon name="swap" />Transfer Başlat</Link>
          <Link className="tile" href="/stock"><Icon name="search" />Stok Sorgula</Link>
        </div>
      )}
      {role === "sorumlu" && (
        <div className="actions" style={{ marginBottom: 14 }}>
          <Link className="tile main" href="/count"><Icon name="count" />Sayım ve Düzeltme</Link>
          <Link className="tile" href="/transfers"><Icon name="swap" />Transferleri Takip Et</Link>
          <Link className="tile" href="/alerts"><Icon name="alert" />Uyarılar</Link>
          <Link className="tile" href="/history"><Icon name="clock" />Tüm Hareketler</Link>
        </div>
      )}
      {role === "yonetici" && (
        <div className="actions" style={{ marginBottom: 14 }}>
          <Link className="tile main" href="/users"><Icon name="users" />Kullanıcı Yönetimi</Link>
          <Link className="tile" href="/reports"><Icon name="report" />Raporlar</Link>
          <Link className="tile" href="/alerts"><Icon name="alert" />Uyarılar</Link>
          <Link className="tile" href="/history"><Icon name="clock" />Tüm Hareketler</Link>
        </div>
      )}

      <div className="kpis">
        <div className="kpi"><div className="k">Toplam ürün</div><div className="v">{d ? d.products : "…"}</div><div className="s">tanımlı aktif ürün</div></div>
        <div className="kpi"><div className="k">Toplam stok miktarı</div><div className="v" style={{ fontSize: 20 }}>{d ? units : "…"}</div><div className="s">birim bazında{role === "personel" ? " (deponuz)" : ""}</div></div>
        <div className="kpi"><div className="k">{role === "personel" ? "Bugünkü girişlerim" : "Günlük stok girişi"}</div><div className="v">{d ? t?.in_count ?? 0 : "…"}</div><div className="s">işlem · bugün</div></div>
        <div className="kpi"><div className="k">{role === "personel" ? "Bugünkü çıkışlarım" : "Günlük stok çıkışı"}</div><div className="v">{d ? t?.out_count ?? 0 : "…"}</div><div className="s">işlem · bugün</div></div>
        <div className="kpi amber"><div className="k">{role === "personel" ? "Teslim bekleyen transfer" : "Bekleyen transfer"}</div><div className="v">{d ? d.open.length : "…"}</div><div className="s">yolda</div></div>
        {over && <div className="kpi warn"><div className="k">Kritik stoktaki ürün</div><div className="v">{d ? crit.length : "…"}</div><div className="s">seviye altı / eşit</div></div>}
        {over && <div className="kpi warn"><div className="k">Geciken transfer</div><div className="v">{d ? late.length : "…"}</div><div className="s">24 saatten uzun</div></div>}
      </div>

      <div className="two">
        <div className="card"><h2 style={{ marginTop: 0 }}>Depo bazında stok (adet)</h2>
          <BarChart labels={whAdet.map((x) => x.warehouse_name)} series={[{ name: "Adet", color: "#1d4ed8" }]} values={whAdet.map((x) => [Number(x.total)])} /></div>
        <div className="card"><h2 style={{ marginTop: 0 }}>Son 7 gün: giriş / çıkış işlemleri</h2>
          <BarChart labels={days} series={[{ name: "Giriş", color: "#047857" }, { name: "Çıkış", color: "#b91c1c" }]} values={(d?.daily ?? []).map((x) => [Number(x.in_count), Number(x.out_count)])} empty="Son 7 günde giriş/çıkış işlemi yok." /></div>
      </div>

      {over && (
        <div className="two">
          <div className="card"><h2 style={{ marginTop: 0 }}>Kritik stok seviyesindeki ürünler</h2>
            {crit.length === 0 ? <div className="notice ok">Kritik seviyede ürün yok.</div> :
              <div className="tablewrap"><table><tbody>{crit.map((c, i) => <tr key={i}><td><b>{c.title}</b></td><td className="neg">{c.detail}</td></tr>)}</tbody></table></div>}</div>
          <div className="card"><h2 style={{ marginTop: 0 }}>Geciken transferler (24 saat+)</h2>
            {late.length === 0 ? <div className="notice ok">Geciken transfer yok.</div> :
              <div className="tablewrap"><table><tbody>{late.map((c, i) => <tr key={i}><td><b>{c.title}</b><div className="muted">{c.detail}</div></td><td className="neg">{dt(c.at)}</td></tr>)}</tbody></table></div>}</div>
        </div>
      )}

      {role === "personel" && (
        <div className="card"><h2 style={{ marginTop: 0 }}>Bekleyen transferler</h2>
          {(d?.open.length ?? 0) === 0 ? <p className="muted">Teslim bekleyen transfer yok.</p> :
            <div className="tablewrap"><table><thead><tr><th>No</th><th>Ürün</th><th>Miktar</th><th>Kaynak → Hedef</th><th>Başlatan</th></tr></thead>
              <tbody>{d!.open.map((t) => <tr key={t.id}><td><b>{trNo(t.transfer_no)}</b></td><td>{t.sku}</td><td>{num(t.quantity)} {t.base_unit}</td><td>{t.from_warehouse_name} → {t.to_warehouse_name}</td><td>{t.started_by}</td></tr>)}</tbody></table></div>}
          <Link className="btn ghost small" style={{ marginTop: 12 }} href="/transfers">Transferlere git</Link></div>
      )}

      <div className="card"><h2 style={{ marginTop: 0 }}>{role === "personel" ? "Son işlemlerim" : "Son gerçekleştirilen işlemler"}</h2>
        {(d?.recent.length ?? 0) === 0 ? <p className="muted">Henüz işlem yok.</p> :
          <div className="tablewrap"><table><thead><tr><th>Tür</th><th>Ürün</th><th>Raf</th><th>Miktar</th><th>Kullanıcı</th><th>Zaman</th></tr></thead>
            <tbody>{d!.recent.map((r) => <tr key={r.id}><td>{TX_LABEL[r.tx_type]}</td><td>{r.sku}</td><td>{r.warehouse_code}/{r.location_code}</td>
              <td className={Number(r.delta) >= 0 ? "pos" : "neg"}>{Number(r.delta) > 0 ? "+" : ""}{num(r.delta)} {r.base_unit}</td><td>{r.user_name}</td><td>{dt(r.created_at)}</td></tr>)}</tbody></table></div>}
      </div>
    </Shell>
  );
}
