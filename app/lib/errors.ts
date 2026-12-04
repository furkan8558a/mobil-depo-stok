// Veritabani hata kodlari (E_...) -> kullaniciya yonelik net Turkce aciklama + yapilacak is
const FRIENDLY: Record<string, string> = {
  E_INSUFFICIENT_STOCK: "Yetersiz stok, işlem yapılmadı. Miktarı düşürün veya sayım yapın.",
  E_BAD_QTY: "Miktar geçersiz. Sıfırdan büyük ve bu ürün için uygun bir sayı girin.",
  E_BAD_UNIT: "Bu ürün için seçilen birim tanımlı değil. Listeden bir birim seçin.",
  E_PRODUCT_NOT_FOUND: "Ürün bulunamadı veya pasif. Kodu kontrol edip yeniden arayın.",
  E_LOCATION_NOT_FOUND: "Raf/konum bulunamadı.",
  E_LOCATION_INACTIVE: "Seçilen raf veya depo pasif. Başka bir konum seçin.",
  E_FORBIDDEN_WAREHOUSE: "Bu depoda işlem yetkiniz yok. Depo sorumlusundan yetki isteyin.",
  E_FORBIDDEN_ROLE: "Bu işlemi yapma yetkiniz yok. Rolünüz bu işleme izin vermiyor.",
  E_SAME_LOCATION: "Kaynak ve hedef konum aynı olamaz.",
  E_REASON_REQUIRED: "Bu işlem için açıklama (gerekçe) yazmak zorunludur.",
  E_TRANSFER_CLOSED: "Bu transfer zaten kapatılmış (iptal edilmiş).",
  E_TRANSFER_NOT_FOUND: "Transfer kaydı bulunamadı.",
  E_UNAUTHENTICATED: "Oturumunuz geçersiz veya hesabınız pasif. Yeniden giriş yapın.",
  E_KEY_REUSED: "Bu işlem anahtarı farklı bir işlem için kullanılmış. Sayfayı yenileyip işlemi yeniden başlatın.",
  E_SELF_LOCKOUT: "Kendi hesabınızın rolünü veya durumunu değiştiremezsiniz.",
  E_BAD_ROLE: "Geçersiz rol seçildi.",
  E_USER_NOT_FOUND: "Kullanıcı bulunamadı.",
  E_BAD_KEY: "İşlem anahtarı üretilemedi. Sayfayı yenileyip tekrar deneyin.",
};

export type RpcResult =
  | { ok: true; data: any; duplicate: boolean }
  | { ok: false; code: string; message: string; uncertain: boolean };

export function parseError(err: { message?: string } | null | undefined): { code: string; message: string; uncertain: boolean } {
  const raw = err?.message ?? "Bilinmeyen hata";
  const m = raw.match(/(E_[A-Z_]+)/);
  if (m) {
    const detail = raw.split(m[1] + ":")[1]?.trim();
    const base = FRIENDLY[m[1]] ?? raw;
    const extra = m[1] === "E_INSUFFICIENT_STOCK" && detail ? ` ${detail}` : "";
    return { code: m[1], message: base + extra, uncertain: false };
  }
  if (/fetch|network|abort|timeout|Failed/i.test(raw)) {
    return {
      code: "NETWORK",
      message: "Bağlantı kesildi veya sunucu yanıt vermedi. İşlemin kaydedilip kaydedilmediği belirsiz. Aynı işlemi tekrar göndermek güvenlidir; çift kayıt oluşmaz.",
      uncertain: true,
    };
  }
  return { code: "UNKNOWN", message: "Beklenmeyen bir hata oluştu: " + raw, uncertain: false };
}
