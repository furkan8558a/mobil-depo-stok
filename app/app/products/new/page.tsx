"use client";
import { FormEvent, useState } from "react";
import Shell from "@/components/Shell";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";

export default function NewProduct() {
  const { profile } = useAuth();
  const [f, setF] = useState({ sku: "", name: "", base_unit: "adet", critical_level: "0", allow_decimal: false });
  const [note, setNote] = useState<{ kind: string; text: string } | null>(null);

  if (profile && profile.role !== "sorumlu")
    return <Shell title="Ürün kartı"><div className="notice err">Ürün kartı yalnızca depo sorumlusu tarafından açılabilir.</div></Shell>;

  async function submit(e: FormEvent) {
    e.preventDefault(); setNote(null);
    const { error } = await supabase.from("products").insert({
      sku: f.sku.trim().toUpperCase(), name: f.name.trim(), base_unit: f.base_unit.trim(),
      critical_level: Number(f.critical_level.replace(",", ".")), allow_decimal: f.allow_decimal });
    if (!error) { setNote({ kind: "ok", text: "Ürün kartı oluşturuldu." }); setF({ ...f, sku: "", name: "" }); return; }
    setNote({ kind: "err", text: error.code === "23505" ? "Bu ürün kodu zaten kayıtlı." :
      error.code === "23514" ? "Ürün kodu 3–30 karakter, yalnızca BÜYÜK harf, rakam ve tire içermeli; kritik seviye negatif olamaz." :
      error.code === "42501" ? "Bu işlem için yetkiniz yok." : "Kaydedilemedi: " + error.message });
  }
  return (
    <Shell title="Yeni ürün kartı">
      <h1>Yeni ürün kartı</h1>
      {note && <div className={"notice " + note.kind} role="status">{note.text}</div>}
      <form className="card" onSubmit={submit}>
        <label className="lbl" htmlFor="s">Ürün kodu</label><input id="s" className="inp" required value={f.sku} onChange={(e) => setF({ ...f, sku: e.target.value })} />
        <label className="lbl" htmlFor="n">Ürün adı</label><input id="n" className="inp" required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <label className="lbl" htmlFor="u">Temel birim</label><input id="u" className="inp" required value={f.base_unit} onChange={(e) => setF({ ...f, base_unit: e.target.value })} />
        <label className="lbl" htmlFor="k">Kritik stok seviyesi</label><input id="k" className="inp" inputMode="decimal" value={f.critical_level} onChange={(e) => setF({ ...f, critical_level: e.target.value })} />
        <label className="lbl"><input type="checkbox" checked={f.allow_decimal} onChange={(e) => setF({ ...f, allow_decimal: e.target.checked })} /> Kesirli miktar girilebilir (kg, lt gibi)</label>
        <button className="btn">Ürün kartını kaydet</button>
      </form>
    </Shell>
  );
}
