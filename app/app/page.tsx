"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import Shell from "@/components/Shell";
import { useAuth } from "@/lib/auth";
import { supabase } from "@/lib/supabase";
import Icon from "@/components/Icon";

export default function Home() {
  const { profile } = useAuth();
  const [critical, setCritical] = useState<any[]>([]);
  const [overdue, setOverdue] = useState(0);
  const isSor = profile?.role === "sorumlu";

  useEffect(() => {
    if (!isSor) return;
    supabase.from("v_critical_stock").select("*").order("sku").then(({ data }) => setCritical(data ?? []));
    supabase.from("v_open_transfers").select("id", { count: "exact", head: true }).eq("is_overdue", true).then(({ count }) => setOverdue(count ?? 0));
  }, [isSor]);

  return (
    <Shell title="Ana ekran">
      <h1>Hızlı işlem</h1>
      <div className="grid">
        <Link className="tile main" href="/op/in"><Icon name="in" />Stok girişi</Link>
        <Link className="tile main" href="/op/out"><Icon name="out" />Stok çıkışı</Link>
        <Link className="tile" href="/op/transfer"><Icon name="swap" />Transfer başlat</Link>
        <Link className="tile" href="/stock"><Icon name="search" />Stok sorgula</Link>
        {isSor && <Link className="tile" href="/count"><Icon name="count" />Sayım / düzeltme</Link>}
        {isSor && <Link className="tile" href="/products/new"><Icon name="plus" />Yeni ürün kartı</Link>}
        {isSor && <Link className="tile" href="/users"><Icon name="users" />Kullanıcı yetkileri</Link>}
      </div>
      {isSor && (
        <>
          <h2>Uyarılar</h2>
          {overdue > 0 && <div className="notice warn">{overdue} transfer 24 saatten uzun süredir yolda. <Link href="/transfers">Transferlere git</Link></div>}
          {critical.length === 0 && overdue === 0 && <div className="notice ok">Kritik seviyede ürün veya geciken transfer yok.</div>}
          {critical.length > 0 && (
            <div className="card">
              <strong>Kritik stok ({critical.length})</strong>
              <table><tbody>
                {critical.map((c) => (
                  <tr key={c.product_id}><td>{c.sku}<div className="muted">{c.name}</div></td>
                    <td className="neg">{Number(c.total_qty)} {c.base_unit}<div className="muted">kritik ≤ {Number(c.critical_level)}</div></td></tr>
                ))}
              </tbody></table>
            </div>
          )}
        </>
      )}
    </Shell>
  );
}
