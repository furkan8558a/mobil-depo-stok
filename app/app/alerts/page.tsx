"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import Shell from "@/components/Shell";
import { supabase } from "@/lib/supabase";
import { dt } from "@/lib/format";

const GROUPS: { kind: string; title: string; pill: string; empty: string; link: string }[] = [
  { kind: "kritik_stok", title: "Kritik stok", pill: "err", empty: "Kritik seviyede ürün yok.", link: "/stock" },
  { kind: "geciken_transfer", title: "24 saati aşan transferler", pill: "err", empty: "Geciken transfer yok.", link: "/transfers" },
  { kind: "bekleyen_transfer", title: "Bekleyen transferler", pill: "warn", empty: "Bekleyen transfer yok.", link: "/transfers" },
  { kind: "geciken_siparis", title: "Geciken siparişler (beklenen teslim tarihi geçti)", pill: "err", empty: "Geciken sipariş yok.", link: "/purchases" },
  { kind: "onay_bekleyen_talep", title: "Onay bekleyen satın alma talepleri", pill: "warn", empty: "Onay bekleyen talep yok.", link: "/purchases" },
];

export default function Alerts() {
  const [rows, setRows] = useState<any[] | null>(null);
  useEffect(() => { supabase.from("v_alerts").select("*").then(({ data }) => setRows(data ?? [])); }, []);
  return (
    <Shell title="Uyarılar" roles={["sorumlu", "satin_alma", "yonetici"]}>
      <h1 className="pagetitle">Uyarılar ve bildirimler</h1>
      <p className="sub">Uyarılar, gerçek stok, transfer ve sipariş kayıtlarından anlık üretilir.</p>
      {rows === null && <p className="muted">Yükleniyor…</p>}
      {rows && GROUPS.filter((g) => rows.some((r) => r.kind === g.kind) || ["kritik_stok", "geciken_transfer", "bekleyen_transfer", "geciken_siparis"].includes(g.kind)).map((g) => {
        const list = rows.filter((r) => r.kind === g.kind);
        return (
          <div className="card" key={g.kind}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><h2 style={{ margin: 0 }}>{g.title}</h2><span className={"pill " + (list.length ? g.pill : "ok")}>{list.length}</span></div>
            {list.length === 0 ? <div className="notice ok">{g.empty}</div> :
              <div className="tablewrap"><table><tbody>{list.map((r, i) => <tr key={i}><td><b>{r.title}</b><div className="muted">{r.detail}</div></td><td className="muted">{r.at ? dt(r.at) : ""}</td></tr>)}</tbody></table></div>}
            <Link className="btn ghost small" style={{ marginTop: 10 }} href={g.link}>İlgili sayfaya git</Link>
          </div>
        );
      })}
    </Shell>
  );
}
