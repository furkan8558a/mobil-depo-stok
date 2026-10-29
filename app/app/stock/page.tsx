"use client";
import { useEffect, useState } from "react";
import Shell from "@/components/Shell";
import ProductPicker, { Product } from "@/components/ProductPicker";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";

export default function StockQuery() {
  const { profile } = useAuth();
  const [product, setProduct] = useState<Product | null>(null);
  const [rows, setRows] = useState<any[]>([]);
  const [transit, setTransit] = useState<any[]>([]);

  useEffect(() => {
    if (!product) { setRows([]); setTransit([]); return; }
    supabase.from("v_stock_overview").select("*").eq("product_id", product.id).order("location_code").then(({ data }) => setRows(data ?? []));
    supabase.from("v_open_transfers").select("*").eq("sku", product.sku).then(({ data }) => setTransit(data ?? []));
  }, [product]);

  const total = rows.reduce((a, r) => a + Number(r.quantity), 0);
  const inTransit = transit.reduce((a, r) => a + Number(r.quantity), 0);

  return (
    <Shell title="Stok sorgula">
      <h1>Stok ve konum</h1>
      <div className="card"><ProductPicker selected={product} onSelect={setProduct} /></div>
      {product && (
        <div className="card">
          <strong>{product.sku} – {product.name}</strong>
          {rows.length === 0 ? <p className="muted">Yetkili olduğunuz depolarda bu ürün için stok kaydı yok.</p> : (
            <table>
              <thead><tr><th>Depo / raf</th><th>Miktar</th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.location_id}><td>{r.warehouse_code} / {r.location_code}</td>
                    <td><strong>{Number(r.quantity)}</strong> {r.base_unit}</td></tr>
                ))}
                <tr><td><strong>Toplam (rafta)</strong></td><td><strong>{total}</strong> {product.base_unit}</td></tr>
              </tbody>
            </table>
          )}
          {inTransit > 0 && <div className="notice warn">Yolda (transferde): {inTransit} {product.base_unit}. Teslim alınana kadar raf stoğuna dahil değildir.</div>}
          {profile?.role === "sorumlu" && total <= Number(product.critical_level) && (
            <div className="notice err">Kritik seviye ({Number(product.critical_level)} {product.base_unit}) veya altında.</div>
          )}
        </div>
      )}
    </Shell>
  );
}
