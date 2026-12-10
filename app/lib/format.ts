export const TX_LABEL: Record<string, string> = {
  acilis: "Açılış bakiyesi", giris: "Stok girişi", cikis: "Stok çıkışı", transfer_cikis: "Transfer sevkiyatı (kaynak çıkışı)",
  transfer_giris: "Transfer teslim alma (hedef girişi)", transfer_iade: "Transfer iptali (iade)", sayim_duzeltme: "Sayım düzeltme", mal_kabul: "Mal kabul (satın alma)",
};

// ---- Depolar arası transfer: 5 aşama ----
export const TR_STEPS = ["talep", "onaylandi", "hazirlaniyor", "sevkiyatta", "teslim_alindi"] as const;
export const TR_LABEL: Record<string, string> = {
  talep: "Talep Oluşturuldu", onaylandi: "Onaylandı", hazirlaniyor: "Hazırlanıyor", sevkiyatta: "Sevkiyatta", teslim_alindi: "Teslim Alındı / Tamamlandı", iptal: "İptal Edildi",
};
export const TR_SHORT: Record<string, string> = { talep: "Talep", onaylandi: "Onay", hazirlaniyor: "Hazırlık", sevkiyatta: "Sevkiyat", teslim_alindi: "Teslim", iptal: "İptal" };
export const TR_REASON: Record<string, string> = { bakim_ihtiyaci: "Bakım ihtiyacı", acil_ariza: "Acil arıza", stok_dengeleme: "Stok dengeleme", iade: "İade", diger: "Diğer" };
// geriye uyum
export const STATUS_LABEL = TR_LABEL;

// ---- Satın alma: 8 aşama ----
export const PR_STEPS = ["talep", "onaylandi", "tedarikci_secildi", "siparis_olusturuldu", "siparis_verildi", "teslimat_bekleniyor", "mal_kabul", "tamamlandi"] as const;
export const PR_LABEL: Record<string, string> = {
  talep: "Talep Oluşturuldu", onaylandi: "Talep Onaylandı", tedarikci_secildi: "Tedarikçi Seçildi", siparis_olusturuldu: "Sipariş Oluşturuldu",
  siparis_verildi: "Sipariş Verildi", teslimat_bekleniyor: "Teslimat Bekleniyor", mal_kabul: "Mal Kabul Yapıldı", tamamlandi: "Tamamlandı", iptal: "İptal Edildi",
};
export const PR_SHORT: Record<string, string> = {
  talep: "Talep", onaylandi: "Onay", tedarikci_secildi: "Tedarikçi", siparis_olusturuldu: "Sipariş", siparis_verildi: "Verildi", teslimat_bekleniyor: "Teslimat", mal_kabul: "Mal kabul", tamamlandi: "Tamam", iptal: "İptal",
};
export const PRIORITY_LABEL: Record<string, string> = { dusuk: "Düşük", normal: "Normal", yuksek: "Yüksek", acil: "Acil" };
export const PRIORITY_PILL: Record<string, string> = { dusuk: "neutral", normal: "neutral", yuksek: "warn", acil: "err" };

export const num = (v: unknown) => new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 3 }).format(Number(v ?? 0));
export const money = (v: unknown) => new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", minimumFractionDigits: 2 }).format(Number(v ?? 0));
export const dt = (v?: string | null) => (v ? new Date(v).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", dateStyle: "short", timeStyle: "medium" }) : "—");
export const dtShort = (v?: string | null) => (v ? new Date(v).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", dateStyle: "short", timeStyle: "short" }) : "");
export const dOnly = (v?: string | null) => (v ? new Date(v + (v.length === 10 ? "T00:00:00+03:00" : "")).toLocaleDateString("tr-TR", { timeZone: "Europe/Istanbul" }) : "—");
export const trNo = (n: number) => "TR-" + String(n).padStart(4, "0");
export const saNo = (n: number) => "SA-" + String(n).padStart(4, "0");
export const spNo = (n: number) => "SP-" + String(n).padStart(4, "0");
export const todayIst = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });
export const dayLabel = (iso: string) => { const [, m, d] = iso.split("-"); return `${d}.${m}`; };

// Stok çıkış nedenleri (zorunlu)
export const OUT_REASON: Record<string, string> = { is_emri_ariza: "İş emri / arıza-bakım", tuketim: "Üretim / tüketim", fire_hurda: "Fire / hurda", numune: "Numune", diger: "Diğer (açıklama zorunlu)" };
export const OUT_REASON_SHORT: Record<string, string> = { is_emri_ariza: "İş emri / arıza-bakım", tuketim: "Üretim / tüketim", fire_hurda: "Fire / hurda", numune: "Numune", diger: "Diğer" };
