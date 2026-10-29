"use client";
import { useEffect, useState } from "react";
import Shell from "@/components/Shell";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";

const LABEL: Record<string, string> = {
  acilis: "Açılış", giris: "Giriş", cikis: "Çıkış", transfer_cikis: "Transfer çıkışı", transfer_giris: "Transfer girişi",
  transfer_iade: "Transfer iadesi", sayim_duzeltme: "Sayım düzeltme",
};

export default function History() {
  const { profile } = useAuth();
  const [rows, setRows] = useState<any[]>([]);
  const [term, setTerm] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const t = term.replace(/[^0-9A-Za-z.\-]/g, "").toUpperCase();
    const h = setTimeout(async () => {
      setLoading(true);
      let q = supabase.from("v_history").select("*").order("created_at", { ascending: false }).limit(50);
      if (t.length >= 2) q = q.ilike("sku", `%${t}%`);
      const { data } = await q; setRows(data ?? []); setLoading(false);
    }, 250);
    return () => clearTimeout(h);
  }, [term]);

  return (
    <Shell title="Hareket geçmişi">
      <h1>Hareket geçmişi</h1>
      <p className="muted">{profile?.role === "sorumlu" ? "Tüm kullanıcıların işlemleri listelenir." : "Yalnızca kendi işlemleriniz listelenir."}</p>
      <input className="inp" placeholder="Ürün koduna göre filtrele" value={term} onChange={(e) => setTerm(e.target.value)} aria-label="Ürün kodu filtresi" />
      {loading && <p className="muted">Yükleniyor…</p>}
      {!loading && rows.length === 0 && <div className="notice warn">Kayıt bulunamadı.</div>}
      {rows.map((r) => (
        <div className="card" key={r.id}>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span className={"pill " + (Number(r.delta) > 0 ? "in" : Number(r.delta) < 0 ? "out" : "neutral")}>{LABEL[r.tx_type] ?? r.tx_type}</span>
            <span className={Number(r.delta) >= 0 ? "pos" : "neg"}>{Number(r.delta) > 0 ? "+" : ""}{Number(r.delta)} {r.base_unit}</span>
          </div>
          <strong>{r.sku}</strong> – {r.product_name}
          <div className="muted">{r.warehouse_code}/{r.location_code} · bakiye {Number(r.balance_after)} · {r.user_name || "Sistem"}</div>
          <div className="muted">{new Date(r.created_at).toLocaleString("tr-TR")}{r.note ? " · " + r.note : ""}</div>
        </div>
      ))}
    </Shell>
  );
}
