"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";

export type Loc = { id: string; code: string; description: string | null; warehouse_id: string; warehouses: { code: string; name: string; is_active: boolean } };

// onlyMine=true: kullanicinin yetkili oldugu depolarin aktif raflari. false: tum aktif raflar (transfer hedefi).
export default function LocationSelect({ label, value, onChange, onlyMine, exclude }: {
  label: string; value: string; onChange: (id: string, label: string) => void; onlyMine: boolean; exclude?: string }) {
  const { profile } = useAuth();
  const [locs, setLocs] = useState<Loc[]>([]);
  useEffect(() => {
    supabase.from("locations").select("id, code, description, warehouse_id, warehouses(code, name, is_active)")
      .eq("is_active", true).order("code").then(({ data }) => setLocs((data as any) ?? []));
  }, []);
  const list = locs.filter((l) => l.warehouses?.is_active && l.id !== exclude &&
    (!onlyMine || profile?.role === "sorumlu" || profile?.warehouseIds.includes(l.warehouse_id)));
  return (
    <div>
      <label className="lbl">{label}</label>
      <select className="inp" value={value} onChange={(e) => onChange(e.target.value, e.target.selectedOptions[0]?.text ?? "")}>
        <option value="">Raf seçin…</option>
        {list.map((l) => <option key={l.id} value={l.id}>{l.warehouses.code} / {l.code}{l.description ? " – " + l.description : ""}</option>)}
      </select>
    </div>
  );
}
