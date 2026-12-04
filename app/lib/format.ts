export const TX_LABEL: Record<string, string> = {
  acilis: "Açılış bakiyesi", giris: "Stok girişi", cikis: "Stok çıkışı", transfer_cikis: "Transfer başlatma",
  transfer_giris: "Transfer teslim alma", transfer_iade: "Transfer iptali (iade)", sayim_duzeltme: "Sayım düzeltme",
};
export const STATUS_LABEL: Record<string, string> = { yolda: "Yolda", teslim_alindi: "Teslim alındı", iptal: "İptal edildi" };
export const num = (v: unknown) => new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 3 }).format(Number(v ?? 0));
export const dt = (v?: string | null) => (v ? new Date(v).toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", dateStyle: "short", timeStyle: "medium" }) : "—");
export const trNo = (n: number) => "TR-" + String(n).padStart(4, "0");
export const todayIst = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Istanbul" });
export const dayLabel = (iso: string) => { const [, m, d] = iso.split("-"); return `${d}.${m}`; };
