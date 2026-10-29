"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type Product = { id: string; sku: string; name: string; base_unit: string; allow_decimal: boolean; critical_level: number; product_units?: { unit: string; factor: number }[] };

// Arama girdisini yalniz harf/rakam/bosluk/tire/nokta ile sinirla (PostgREST filtre enjeksiyonunu onler)
const clean = (s: string) => s.replace(/[^0-9A-Za-zÇĞİÖŞÜçğıöşü .\-]/g, "").trim();

export default function ProductPicker({ onSelect, selected }: { onSelect: (p: Product | null) => void; selected: Product | null }) {
  const [term, setTerm] = useState("");
  const [list, setList] = useState<Product[]>([]);
  const [busy, setBusy] = useState(false);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    const t = clean(term);
    if (t.length < 2) { setList([]); setSearched(false); return; }
    const h = setTimeout(async () => {
      setBusy(true);
      const { data } = await supabase
        .from("products")
        .select("id, sku, name, base_unit, allow_decimal, critical_level, product_units(unit, factor)")
        .eq("is_active", true)
        .or(`sku.ilike.%${t}%,name.ilike.%${t}%,barcode.eq.${t}`)
        .order("sku").limit(8);
      setList((data as any) ?? []); setSearched(true); setBusy(false);
    }, 250);
    return () => clearTimeout(h);
  }, [term]);

  if (selected) {
    return (
      <div className="picked">
        <div><strong>{selected.sku}</strong><div>{selected.name}</div><div className="muted">Temel birim: {selected.base_unit}</div></div>
        <button type="button" className="btn small ghost" onClick={() => { onSelect(null); setTerm(""); }}>Değiştir</button>
      </div>
    );
  }
  return (
    <div>
      <label className="lbl" htmlFor="pp">Ürün kodu veya adı</label>
      <input id="pp" className="inp" inputMode="search" autoComplete="off" placeholder="Örn. RLM-6204 veya rulman" value={term} onChange={(e) => setTerm(e.target.value)} />
      {busy && <p className="muted">Aranıyor…</p>}
      {searched && !busy && list.length === 0 && (
        <div className="notice warn">Bu kodla ürün bulunamadı. Kodu kontrol edin ya da ürün adının bir kısmını yazın.</div>
      )}
      <ul className="results">
        {list.map((p) => (
          <li key={p.id}><button type="button" className="row" onClick={() => onSelect(p)}><strong>{p.sku}</strong><span>{p.name}</span></button></li>
        ))}
      </ul>
    </div>
  );
}
