"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";

type W = { id: string; code: string; name: string; is_active: boolean };
type L = { id: string; code: string; description: string | null; warehouse_id: string; is_active: boolean };

// Depo seç → raf seç. mine=true: yalnızca kullanıcının yetkili olduğu depolar. exclude: aynı rafı hedef olarak engelle.
export default function WarehouseShelfSelect({ label, value, onChange, mine, exclude }: {
  label: string; value: string; onChange: (locId: string, text: string, whName?: string) => void; mine: boolean; exclude?: string }) {
  const { profile } = useAuth();
  const [whs, setWhs] = useState<W[]>([]);
  const [locs, setLocs] = useState<L[]>([]);
  const [wh, setWh] = useState("");
  useEffect(() => {
    supabase.from("warehouses").select("id, code, name, is_active").eq("is_active", true).order("code").then(({ data }) => setWhs((data as any) ?? []));
    supabase.from("locations").select("id, code, description, warehouse_id, is_active").eq("is_active", true).order("code").then(({ data }) => setLocs((data as any) ?? []));
  }, []);
  useEffect(() => { if (!value) setWh(""); }, [value]);
  const wlist = whs.filter((w) => !mine || profile?.role !== "personel" || profile.warehouseIds.includes(w.id));
  const shelves = locs.filter((l) => l.warehouse_id === wh && l.id !== exclude);
  return (
    <div>
      <label className="lbl">{label}<span className="req" title="Zorunlu alan" aria-label="zorunlu" /></label>
      <div className="cols">
        <select className="inp" aria-label={label + " – depo"} value={wh} onChange={(e) => { setWh(e.target.value); onChange("", ""); }}>
          <option value="">Depo seçin…</option>
          {wlist.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
        </select>
        <select className="inp" aria-label={label + " – raf"} value={value} disabled={!wh}
          onChange={(e) => { const l = locs.find((x) => x.id === e.target.value); const w = whs.find((x) => x.id === wh); onChange(e.target.value, l ? `${w?.name} / ${l.code}` : "", w?.name); }}>
          <option value="">Raf seçin…</option>
          {shelves.map((l) => <option key={l.id} value={l.id}>{l.code}{l.description ? " – " + l.description : ""}</option>)}
        </select>
      </div>
    </div>
  );
}
