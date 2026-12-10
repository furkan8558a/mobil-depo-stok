"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import BarcodeScanner from "@/components/BarcodeScanner";

export type Product = { id: string; sku: string; name: string; base_unit: string; allow_decimal: boolean; critical_level: number; product_units?: { unit: string; factor: number }[] };

// Arama girdisini yalniz harf/rakam/bosluk/tire/nokta ile sinirla (PostgREST filtre enjeksiyonunu onler)
const clean = (s: string) => s.replace(/[^0-9A-Za-zÇĞİÖŞÜçğıöşü .\-]/g, "").trim();

export default function ProductPicker({ onSelect, selected }: { onSelect: (p: Product | null) => void; selected: Product | null }) {
  const [term, setTerm] = useState("");
  const [list, setList] = useState<Product[]>([]);
  const [busy, setBusy] = useState(false);
  const [searched, setSearched] = useState(false);
  const [scan, setScan] = useState(false);
  const [all, setAll] = useState<Product[] | null>(null);   // "Listeden seç": tüm aktif ürünler (fare ile seçmek için)
  const [msg, setMsg] = useState("");
  const SEL = "id, sku, name, base_unit, allow_decimal, critical_level, product_units(unit, factor)";

  // Tam eşleşme: barkod veya ürün kodu (el barkod okuyucu, kamera ve elle yazma aynı yolu kullanır)
  async function lookup(raw: string) {
    const c = clean(raw);
    setMsg("");
    if (c.length < 2) return;
    setBusy(true);
    const { data } = await supabase.from("products").select(SEL).eq("is_active", true).or(`barcode.eq.${c},sku.ilike.${c}`).limit(8);
    setBusy(false);
    const rows = ((data as any) ?? []) as Product[];
    if (rows.length === 1) { onSelect(rows[0]); setTerm(""); setList([]); return; }
    if (rows.length === 0) { setMsg(`“${c}” barkodu veya ürün kodu kayıtlı değil. Kodu kontrol edin; yeni ürünü yönetici tanımlamalıdır.`); return; }
    setList(rows); setSearched(true);
  }

  async function toggleAll() {
    if (all) { setAll(null); return; }
    setBusy(true);
    const { data } = await supabase.from("products").select(SEL).eq("is_active", true).order("name").limit(500);
    setBusy(false); setAll(((data as any) ?? []) as Product[]);
  }

  useEffect(() => {
    const t = clean(term);
    if (t.length < 2) { setList([]); setSearched(false); return; }
    const h = setTimeout(async () => {
      setBusy(true);
      const { data } = await supabase
        .from("products")
        .select(SEL)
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
        <div><strong>{selected.sku}</strong><div>{selected.name}</div><div className="muted">Ölçü birimi: {selected.base_unit}</div></div>
        <button type="button" className="btn small ghost" onClick={() => { onSelect(null); setTerm(""); }}>Değiştir</button>
      </div>
    );
  }
  return (
    <div>
      <label className="lbl" htmlFor="pp">Barkod, ürün kodu veya adı<span className="req" title="Zorunlu alan" aria-label="zorunlu" /></label>
      <div className="scanrow">
        <input id="pp" className="inp" inputMode="search" autoComplete="off" placeholder="Barkodu okutun veya yazın (örn. 8690000000012)" value={term}
          onChange={(e) => { setTerm(e.target.value); setMsg(""); }}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); lookup(term); } }} />
        <button type="button" className="btn small" onClick={() => setScan(true)} aria-label="Kamerayla barkod tara">Kamera</button>
        <button type="button" className="btn small ghost" onClick={toggleAll} aria-expanded={!!all}>{all ? "Listeyi kapat" : "Listeden seç"}</button>
      </div>
      {all && (
        <ul className="results picklist" aria-label="Tüm ürünler">
          {all.length === 0 && <li className="muted" style={{ padding: 10 }}>Kayıtlı ürün yok.</li>}
          {all.map((p) => (
            <li key={p.id}><button type="button" className="row" onClick={() => { onSelect(p); setAll(null); }}><strong>{p.sku}</strong><span>{p.name}</span></button></li>
          ))}
        </ul>
      )}
      {scan && <BarcodeScanner onClose={() => setScan(false)} onCode={(code) => { setScan(false); setTerm(code); lookup(code); }} />}
      {msg && <div className="notice warn" role="alert">{msg}</div>}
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
