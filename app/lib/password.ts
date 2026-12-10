// Şifre politikası (Hesabım > Şifre değiştir): en az 8 karakter, en az bir harf ve bir rakam, eskisiyle aynı olamaz.
export function checkPassword(pw: string, old?: string): string | null {
  if (pw.length < 8) return "Yeni şifre en az 8 karakter olmalı.";
  if (!/[A-Za-zÇĞİÖŞÜçğıöşü]/.test(pw)) return "Yeni şifre en az bir harf içermeli.";
  if (!/\d/.test(pw)) return "Yeni şifre en az bir rakam içermeli.";
  if (old !== undefined && pw === old) return "Yeni şifre eskisiyle aynı olamaz.";
  return null;
}
