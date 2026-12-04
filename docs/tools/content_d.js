const fs = require("fs");
const path = require("path");
const { P, H2, H3, BUL, SP, table, fig } = require("./lib_docx");
const DG = path.join(__dirname, "..", "diagrams") + "/";
const MATRIX = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "tests", "test_matrix_22.json"), "utf8"));

function mapping() {
  return [
    H2("Rapor yapısı ve istenen bölümlerle eşleşme"),
    P("Proje isteminde (SwiftStock) raporda yer alması istenen 14 başlık ile bu raporun bölümleri aşağıda eşlenmiştir. Ödev belgesinin (CENG 409) rapor yapısı korunmuş, istenen başlıklar bu yapının içine yerleştirilmiştir."),
    table(["İstenen başlık", "Bu raporda", "İstenen başlık", "Bu raporda"],
      [["1. Problem, amaç, kullanıcılar", "Bölüm 1.1–1.2, 2", "8. Süreç akışları", "Bölüm 5.2–5.3"],
       ["2. Kapsam ve kapsam dışı", "Bölüm 1.3", "9. Veritabanı tasarımı ve ER", "Bölüm 5.5"],
       ["3. Başarı kriterleri", "Bölüm 3.4", "10. Kullanıcı arayüzü tasarımı", "Bölüm 6"],
       ["4. Fonksiyonel gereksinimler", "Bölüm 3.1", "11. Gerçekleştirilen yazılım modülleri", "Bölüm 7.5"],
       ["5. Fonksiyonel olmayan gereksinimler", "Bölüm 3.2", "12. Test senaryoları ve sonuçları", "Bölüm 9, Ek A"],
       ["6. Roller ve yetki matrisi", "Bölüm 3.5", "13. Yayınlama bilgileri", "Bölüm 7.6"],
       ["7. Kullanım senaryoları", "Bölüm 4, 5.6", "14. Sonuç ve değerlendirme", "Bölüm 11"]],
      [3300, 1900, 3300, 1900], { size: 17 }),
  ];
}

function useCase() {
  return [
    H2("5.6 Kullanım durumu (Use Case) diyagramı"),
    P("Şekil 5.7 üç kullanıcı rolünü ve dış kimlik servisini gösterir. Yönetici ve sorumlu izleme/denetim yetkilerine sahiptir, stok hareketini yalnızca depo personeli üretir (IK-15). Her kullanım durumu bir veya daha fazla gereksinime ve ekrana bağlanır."),
    ...fig(DG + "sekil_5_7_use_case.png", 800, "Şekil 5.7 – Kullanım durumu (Use Case) diyagramı"),
    table(["Kullanım durumu", "Aktör(ler)", "Gereksinim", "Ekran"],
      [["UC-01 Giriş yap", "Tümü", "F01", "Giriş"], ["UC-02 Ürün ara, stok/raf sorgula", "Tümü", "F04, F11", "Ürün ve Stok Sorgula"],
       ["UC-03 / UC-04 Stok girişi / çıkışı", "Personel", "F06, F07, F15, F16", "Stok Girişi / Çıkışı"], ["UC-05 / UC-06 Transfer başlat / teslim al", "Personel", "F08", "Transfer Başlat, Transferler"],
       ["UC-07 Kendi geçmişini gör", "Personel", "F12", "Hareket Geçmişi"], ["UC-08 Sayım ve düzeltme", "Sorumlu", "F10", "Sayım ve Düzeltme"],
       ["UC-09 Transferi gerekçeyle iptal et", "Sorumlu", "F09", "Transferler"], ["UC-10 Tüm hareketleri filtreleyerek incele", "Sorumlu, Yönetici", "F12", "Hareket Geçmişi"],
       ["UC-11 Uyarıları izle", "Sorumlu, Yönetici", "F13, F14", "Uyarılar, bildirim zili, Panel"], ["UC-12 Panel ve raporlar", "Tümü (rapor: Yönetici)", "F19, F20", "Panel, Raporlar"],
       ["UC-13 / UC-14 Hesap oluştur-pasife al / rol ve depo yetkisi ata", "Yönetici", "F18", "Kullanıcı Yönetimi"]],
      [4300, 2300, 1700, 2900], { size: 17, zebra: true }),
    SP(100),
    H3("5.5.4 İstemdeki tablo adlarıyla eşleşme"),
    table(["İstenen tablo", "Bu projedeki karşılığı", "Not"],
      [["profiles / users", "`profiles` (+ Supabase `auth.users`)", "Kullanıcı, ad, e-posta, rol, aktiflik"],
       ["roles", "`profiles.role` (CHECK: personel, sorumlu, yonetici)", "Rol tablosu yerine kısıt: rol sayısı sabit ve küçük; yanlış rol değeri veritabanı düzeyinde engellenir"],
       ["warehouses, locations", "`warehouses`, `locations`", "Ana Depo, Bakım-Onarım Ara Deposu; 11 raf"],
       ["products", "`products` (+ `product_units`)", "Ürün kodu, ad, açıklama, ölçü birimi, kritik seviye, alternatif birimler"],
       ["inventory", "`stock`", "(ürün, raf) başına miktar; negatif olamaz"],
       ["stock_movements", "`stock_transactions`", "Değiştirilemez hareket defteri (tetikleyici)"],
       ["transfers", "`transfers`", "Transfer numarası (TR-0001), kaynak/hedef, tarihler, başlatan/teslim alan, durum"],
       ["notifications", "`v_alerts` görünümü", "Ayrı tablo yerine anlık üretilen görünüm: uyarılar her zaman gerçek stok/transfer kayıtlarıyla tutarlıdır, bayat bildirim oluşmaz"]],
      [2300, 4300, 4600], { size: 17, zebra: true }),
  ];
}

function modules() {
  const G = { fill: "E3F4EC" }, Y = { fill: "FFF3D6" };
  const st = (t, o) => ({ t, ...o });
  return [
    H2("7.5 Gerçekleştirilen yazılım modülleri"),
    P("Tasarlanan ile gerçekten çalışan özellikler ayrılmıştır. ‘Gerçekleştirildi’, kodun yazıldığı, derlendiği ve veritabanı/HTTP katmanında otomatik testlerle doğrulandığı anlamına gelir; **gerçek tarayıcıda ve canlı bulut ortamında doğrulama ekip tarafından yapılacaktır** (Bölüm 9.6)."),
    table(["Modül", "Durum", "Neler çalışıyor?", "Doğrulama"],
      [["1. Giriş ekranı", st("Kod tamam; canlıda doğrulanacak", Y), "Kullanıcı adı/e-posta + şifre (Supabase Auth), role göre panel, pasif hesabın girişi engellenir, anlaşılır hata mesajları", "Yetki katmanı: TC-19, TC-27, SD-02. Gerçek giriş (GoTrue) yerelde yok"],
       ["2. Ana panel (Dashboard)", st("Gerçekleştirildi", G), "Personel, sorumlu ve yönetici için ayrı içerik; toplam ürün, birim bazında stok, depo bazında stok grafiği, günlük giriş/çıkış, son 7 gün grafiği, bekleyen/geciken transfer, kritik ürünler, son işlemler; veriler veritabanı görünümlerinden", "SD-16, SD-17, API-09; derleme"],
       ["3. Ürün ve stok sorgulama", st("Gerçekleştirildi", G), "Kod/ad/barkod arama; ürün kodu, ad, açıklama, ölçü birimi, kritik seviye, depo, raf, mevcut stok; ürüne dokununca tüm depo/raflardaki durum", "API-01, SD-03, SD-10"],
       ["4. Stok girişi", st("Gerçekleştirildi", G), "Depo → raf → ürün → miktar → birim → açıklama; onay ekranı; geçerlilik denetimleri; hareket kaydı", "TC-01, TC-12–14"],
       ["5. Stok çıkışı", st("Gerçekleştirildi", G), "Yetersiz stok reddi; çift gönderim engeli; yeni stok gösterilir; istem örneği (60 → 50) doğrulandı", "TC-02–05, SD-04"],
       ["6. Depolar arası transfer", st("Gerçekleştirildi", G), "Beş aşamalı (talep → onay → hazırlık → sevkiyat → teslim) + iptal; stok yalnız sevkiyatta (kaynak) ve teslimde (hedef) değişir; transit stok; stepper; çift tıklama/aşama atlama engeli; 24 saat+ uyarısı", "W-01–W-10, TC-08–11, SD-06, SD-07, API-10"],
       ["7. Stok sayımı ve düzeltme", st("Gerçekleştirildi", G), "Yalnız sorumlu; fark hesabı; zorunlu gerekçe; eski/yeni/fark/kullanıcı/tarih saklanır", "TC-18, API-11, SD-07"],
       ["8. Hareket geçmişi", st("Gerçekleştirildi", G), "Tüm hareket türleri; tarih aralığı, kullanıcı, ürün, depo ve işlem türü filtreleri; personel yalnız kendi hareketleri", "SD-09, API-17 (filtreler arayüz kodunda; HTTP düzeyinde tek tek test edilmedi)"],
       ["9. Kritik stok ve uyarılar", st("Gerçekleştirildi", G), "Kritik stok, bekleyen transfer ve 24 saat+ transfer uyarıları; bildirim zili; gerçek kayıtlardan üretilir", "SD-05, SD-16, TC-23"],
       ["Yönetici: kullanıcı yönetimi", st("Gerçekleştirildi (hesap oluşturma canlıda doğrulanacak)", Y), "Hesap oluşturma (signUp, pasif doğar), pasife alma, rol ve depo yetkisi atama; kendini kilitleme engeli", "SD-14, API-16, TC-31. Hesap oluşturma (GoTrue signUp) yerelde yok"],
       ["Yönetici: raporlar", st("Gerçekleştirildi", G), "Birim/depo bazında stok, kullanıcı bazında işlem sayıları, kritik stok, son transferler; yazdırma", "Derleme; görünümler SD-17"],
       ["Geri tuşu ve gezinme", st("Gerçekleştirildi", G), "Üst çubukta Geri; sol menü (mobilde açılır); bildirim zili; kullanıcı bilgisi", "Demo testi (50 kontrol); derleme"]],
      [2300, 1900, 6100, 4270], { size: 16, zebra: true }),
  ];
}

function publishing() {
  return [
    H2("7.6 Yayınlama bilgileri"),
    P("Canlıya alma (Supabase projesi, GitHub, Vercel) **ekip tarafından yapılacaktır**; adımlar `docs/DEPLOY.md` içindedir. Aşağıdaki tablo bu çalışma sonunda gerçek durumu gösterir; yayınlanmamış hiçbir şey yayınlanmış gibi yazılmamıştır."),
    table(["Bilgi", "Durum / değer"],
      [["Canlı uygulama bağlantısı", "Henüz yayınlanmadı → [Vercel dağıtımından sonra yazılacak]"],
       ["GitHub bağlantısı", "Yerel git deposu hazır (anlamlı commit geçmişiyle); GitHub’a gönderme ekipte → [https://github.com/…/mobil-depo-stok]"],
       ["Kullanılan teknolojiler", "Next.js 14, React 18, TypeScript 5, supabase-js 2, Supabase (Auth + PostgreSQL + PostgREST), Vercel, GitHub"],
       ["Veritabanı bağlantı durumu", "Şema, RLS, fonksiyonlar ve örnek veri yerel PostgreSQL 16 + PostgREST ortamında test edildi. Supabase bulut projesi henüz kurulmadı; bağlantı yapılandırması iki ortam değişkenidir (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY)"],
       ["Demo kullanıcıları", "ahmet.yilmaz (Personel, Ana Depo) · elif.demir (Personel, Bakım-Onarım Ara Deposu) · mehmet.kaya (Sorumlu) · can.aksoy (Satın Alma) · ayse.celik (Yönetici); alan adı @swiftstock.test; giriş ekranında yalnız kullanıcı adı yazmak yeterlidir. **Şifreler kaynak kodda ve veritabanında yoktur**; hesaplar Supabase Auth’ta ekip tarafından oluşturulur"],
       ["Kullanım", "Giriş yapın → role özel panel; personel stok girişi/çıkışı/transfer yapar ve gelen transferi teslim alır; sorumlu sayım yapar ve transferi iptal eder; yönetici izler, rapor alır ve kullanıcıları yönetir"],
       ["Yönetim", "Ürün ve depo tanımları Supabase SQL Editor’dan (db/ betikleri); kullanıcı hesapları uygulamada Kullanıcı Yönetimi ekranından; yedekleme ve kota takibi Supabase panelinden"],
       ["Ekipten gerekenler", "Supabase, GitHub ve Vercel hesapları; 5 demo şifresi; ortam değişkenleri; e-posta doğrulamasının kapatılması (DEPLOY.md A-2)"]],
      [3300, 11270], { size: 17 }),
  ];
}

function newModules() {
  return [
    H2("7.5a Transfer ve Satın Alma modülleri (güncel kapsam)"),
    P("Bu bölüm, ilk tesliminden sonra eklenen iki bağımsız iş akışını ve yeni rolü özetler. **İkisi birbirinden bağımsızdır:** transfer kayıtları satın alma kaydına, satın alma kayıtları transfere bağlanmaz; stok hareket defterinde mal kabul yalnız satın almaya, transfer hareketleri yalnız transfere bağlıdır (test W-10)."),
    H3("Depolar arası transfer – 5 aşama"),
    table(["Aşama", "Kim yapar?", "Stok etkisi"],
      [["1. Talep oluşturuldu", "Depo personeli (yetkili olduğu depoyu içeren) veya sorumlu", "Yok"],
       ["2. Onaylandı", "Depo sorumlusu", "Yok"],
       ["3. Hazırlanıyor", "Kaynak depo personeli", "Yok"],
       ["4. Sevkiyatta", "Kaynak depo personeli", "Kaynak raf stoğu düşer; ürün ‘Transferdeki Stok’ta görünür"],
       ["5. Teslim alındı / tamamlandı", "Hedef depo personeli", "Hedef raf stoğu artar"],
       ["İptal", "Depo sorumlusu (gerekçeli)", "Sevkiyattaysa kaynak rafa iade edilir"]],
      [3200, 5400, 5970], { size: 17, zebra: true }),
    P("Transfer nedenleri: bakım ihtiyacı, acil arıza, stok dengeleme, iade, diğer. Aşama sırası veritabanında (satır kilidi + durum denetimi) zorlanır; aynı butona iki kez basmak ikinci bir stok hareketi üretmez.", { before: 100 }),
    H3("Satın alma ve sipariş – 8 aşama"),
    table(["Aşama", "Kim yapar?", "Stok etkisi"],
      [["1. Talep oluşturuldu", "Depo personeli veya sorumlu (ürün, miktar, neden, öncelik, ihtiyaç tarihi, departman)", "Yok"],
       ["2. Talep onaylandı", "Depo sorumlusu", "Yok"],
       ["3. Tedarikçi seçildi", "Satın alma personeli (teklifleri karşılaştırır: birim fiyat, teslimat süresi)", "Yok"],
       ["4. Sipariş oluşturuldu", "Satın alma personeli (miktar, fiyat, tarihler; düzenlenebilir)", "Yok"],
       ["5. Sipariş verildi", "Satın alma personeli", "Yok"],
       ["6. Teslimat bekleniyor", "Satın alma personeli", "Yok"],
       ["7. Mal kabul yapıldı", "Depo personeli (teslim alınan, hasarlı, raf)", "Stok += teslim alınan − hasarlı"],
       ["8. Tamamlandı", "Depo sorumlusu (mal kabul onayı)", "Yok"]],
      [3200, 6400, 4970], { size: 17, zebra: true }),
    P("Satın alma personeli yalnız tedarikçi, teklif ve sipariş verisini yönetir; stok hareketi yapamaz, talep onaylayamaz, mal kabul yapamaz. Eksik teslimat ve geciken sipariş işaretlenir; panelde 7 sayaç (bekleyen/sevkiyattaki/tamamlanan transfer, onay bekleyen talep, verilen sipariş, teslimat bekleyen, kritik stok) bulunur.", { before: 100 }),
    H3("Varsayımlar"),
    BUL("Satın Alma Personeli demo hesabı: **Can Aksoy** (`can.aksoy`); ad ekip tarafından değiştirilebilir."),
    BUL("İkinci depo ‘Bakım-Onarım Ara Deposu’ olarak yeniden adlandırıldı (kod: BOA); mevcut kullanıcılar ve roller korundu."),
    BUL("Satın alma talebini depo personeli ve sorumlu açabilir; mal kabulde stoğa yalnız hasarsız miktar eklenir."),
    BUL("Gerçek Supabase Auth girişi, gerçek tarayıcı/telefon testi ve canlı dağıtım ekip tarafından yapılacaktır; Realtime, çevrimdışı mod ve kamera ile barkod okuma kapsam dışıdır."),
  ];
}

function matrix22() {
  const fillOf = (s) => (s.startsWith("Basarili") ? "E3F4EC" : s === "Kismen" ? "FFF3D6" : "FBE9E7");
  const tr = (s) => ({ "Basarili (otomatik)": "Başarılı (otomatik test)", Kismen: "Kısmen", Yapilmadi: "Yapılmadı" }[s] ?? s);
  const n = (k) => MATRIX.filter((m) => m.status === k).length;
  return [
    H2("9.7 İstemdeki 22 test senaryosunun durumu"),
    P(`SwiftStock isteminin Bölüm 9’unda sayılan 22 senaryo, gerçekten çalıştırılmış testlerle eşlenmiştir. Sonuç: **${n("Basarili (otomatik)")} senaryo otomatik testlerle başarılı**, **${n("Kismen")} senaryo kısmen** (gerçek giriş veya tarayıcı gerektiren kısım canlıda doğrulanacak), **${n("Yapilmadi")} senaryo yapılmadı** (gerçek mobil cihaz). Çalıştırılmamış hiçbir test başarılı gösterilmemiştir. Tablo \`tests/test_matrix_22.json\` dosyasından otomatik üretilir.`),
    table(["#", "Senaryo", "Beklenen", "Eşlenen testler", "Durum", "Sınır / not"],
      MATRIX.map((m) => [{ t: String(m.no), bold: true }, m.scenario, m.expected, m.tests.join(", ") || "—", { t: tr(m.status), fill: fillOf(m.status) }, m.limit || ""]),
      [500, 3000, 3300, 2400, 1600, 3770], { size: 15, zebra: true, cantSplit: true }),
  ];
}

module.exports = { mapping, useCase, modules, newModules, publishing, matrix22 };
