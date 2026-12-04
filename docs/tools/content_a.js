const { D, P, H1, H2, H3, BUL, NUM, BR, SP, table, kv, C, FONT, INK, GREY, runs } = require("./lib_docx");
const { Paragraph, TextRun, AlignmentType, TableOfContents } = D;

const W = 9638; // portre icerik genisligi (dxa)

function cover() {
  const c = [];
  c.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 600, after: 60 }, children: [new TextRun({ text: "PAMUKKALE ÜNİVERSİTESİ", font: FONT, bold: true, size: 30, color: INK })] }));
  c.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 }, children: [new TextRun({ text: "ENDÜSTRİ MÜHENDİSLİĞİ BÖLÜMÜ", font: FONT, bold: true, size: 26, color: INK })] }));
  c.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 60 }, children: [new TextRun({ text: "CENG 409 – Sistem Analizi ve Tasarımı", font: FONT, size: 24, color: GREY })] }));
  c.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 480 }, children: [new TextRun({ text: "2026-2027 Eğitim Öğretim Yılı Dönem Projesi", font: FONT, size: 24, color: GREY })] }));
  c.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 120 }, children: [new TextRun({ text: "SwiftStock – Mobil Depo ve Stok Takip Sistemi", font: FONT, bold: true, size: 40, color: INK })] }));
  c.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 480 }, children: [new TextRun({ text: "Sistem Analizi, Tasarımı ve Yapay Zekâ Destekli Canlı Uygulama Geliştirme – Proje Raporu", font: FONT, size: 24, color: GREY })] }));
  c.push(H3("Ekip bilgileri"));
  c.push(table(["Ekip üyesi (Ad Soyad)", "Öğrenci no", "Görev / katkı alanı"],
    [["[Ad Soyad – ekip dolduracak]", "[No]", "[Örn. gereksinim ve senaryo analizi]"], ["[Ad Soyad]", "[No]", "[Örn. diyagramlar ve veri modeli]"], ["[Ad Soyad]", "[No]", "[Örn. uygulama ve yayınlama]"], ["[Ad Soyad]", "[No]", "[Örn. test ve doğrulama]"], ["[Ad Soyad]", "[No]", "[Örn. rapor ve sunum]"]],
    [4200, 1600, 3838], { size: 19 }));
  c.push(SP(200));
  c.push(H3("Teslim bağlantıları ve test hesapları (Ödev Bölüm 11)"));
  c.push(table(["Öğe", "Değer"],
    [[{ t: "Canlı sistem adresi", bold: true }, "[Vercel dağıtımından sonra yazılacak: https://…vercel.app]"],
     [{ t: "GitHub deposu", bold: true }, "[https://github.com/…/mobil-depo-stok – öğretim elemanına erişim verilecek]"],
     [{ t: "Demo hesabı – Depo Personeli 1", bold: true }, "Ahmet Yılmaz · kullanıcı adı: ahmet.yilmaz (ahmet.yilmaz@swiftstock.test) · yetkili depo: Ana Depo · şifre: [ekip belirler]"],
     [{ t: "Demo hesabı – Depo Personeli 2", bold: true }, "Elif Demir · kullanıcı adı: elif.demir (elif.demir@swiftstock.test) · yetkili depo: Bakım-Onarım Ara Deposu · şifre: [ekip belirler]"],
     [{ t: "Demo hesabı – Depo Sorumlusu", bold: true }, "Mehmet Kaya · kullanıcı adı: mehmet.kaya (mehmet.kaya@swiftstock.test) · şifre: [ekip belirler]"],
     [{ t: "Demo hesabı – Yönetici", bold: true }, "Ayşe Çelik · kullanıcı adı: ayse.celik (ayse.celik@swiftstock.test) · şifre: [ekip belirler]"],
     [{ t: "Veritabanı", bold: true }, "Supabase (PostgreSQL), kalıcı. Şema ve örnek veri: depodaki `db/` klasörü"]],
    [3000, 6638], { size: 19 }));
  c.push(P("Not: Köşeli parantezli alanlar, canlıya alma ve ekip bilgileri tamamlandıktan sonra doldurulmalıdır (bkz. `docs/DEPLOY.md`). Bu alanlar bilerek boş bırakılmıştır; bilgi uydurulmamıştır.", { size: 18, color: GREY, before: 120 }));
  c.push(BR());
  c.push(H2("İçindekiler"));
  c.push(new TableOfContents("İçindekiler", { hyperlink: true, headingStyleRange: "1-2" }));
  c.push(BR());
  return c;
}

function s1() {
  return [
    H1("1. Problem Tanımı, Amaç, Kapsam ve Varsayımlar"),
    H2("1.1 Problem tanımı"),
    P("Bir üretim işletmesinin bakım-onarım ve yedek parça deposunda stok giriş, çıkış, transfer ve sayım işlemleri çoğu zaman kâğıt formlar, Excel dosyaları ve sözlü iletişimle izlenir. Bu durum dört temel soruna yol açar: (1) **stok bilgisi güvenilmez** olur (gerçek raf ile kayıt uyuşmaz); (2) **hareketler izlenemez** (kim, ne zaman, neden değiştirdi bilinmez); (3) **eşzamanlı işlemler çakışır** (iki kişi aynı son parçayı çıkarır, aynı kayıt iki kez girilir); (4) **yetki karışır** (herkes her şeyi düzeltebilir). Saha çalışanı çoğu zaman eldiven giymiş, ayakta ve telefonla çalıştığı için çözümün mobil, hızlı ve hataya dayanıklı olması gerekir."),
    H2("1.2 Amaç"),
    P("Depo personelinin stok giriş, çıkış ve transfer işlemlerini telefondan güvenli biçimde yapabildiği; depo sorumlusunun stok, kritik seviye, sayım farkı ve kullanıcı bazlı hareket geçmişini izleyebildiği, **kalıcı veritabanına dayanan ve internet üzerinden yayınlanabilen** bir sistemin analiz edilmesi, tasarlanması ve çalışan en küçük uygulanabilir sürümünün geliştirilmesidir. Başarı ölçütü teknoloji çeşitliliği değil, analiz ile çalışan ürün arasındaki tutarlılıktır (Ödev Bölüm 13)."),
    H2("1.3 Kapsam"),
    table(["Kapsam içi", "Kapsam dışı (bilinçli)"],
      [[["Kullanıcı girişi ve dört rol (depo personeli, depo sorumlusu, satın alma personeli, yönetici)", "Depo ataması ve rol bazlı yetki", "Ürün kodu/adı ile arama; ürün, açıklama, birim, kritik seviye, depo, raf ve miktar görünümü", "Stok girişi, çıkışı, çoklu birim dönüşümü", "İki aşamalı depo/raf transferi ve iptali", "Sayım/düzeltme (stok farkı)", "Güncel stok, konum ve yoldaki miktar sorgusu", "Role özel dashboard, filtreli hareket geçmişi, kullanıcı bazlı izleme", "Kritik stok ve geciken transfer uyarıları (bildirim zili), yönetici raporları", "Mobil uyumlu kurumsal arayüz (sol menü, geri tuşu), kalıcı veri; yönetici için hesap/rol/depo yetkisi yönetimi"],
        ["Muhasebe, ERP, satın alma entegrasyonu", "Kamera ile barkod/QR okutma (isteğe bağlı özellik; uygulanmadı)", "Çevrimdışı çalışma ve işlem kuyruğu", "Mağaza (App Store/Google Play) yayını", "Gerçek işletme verisi (sentetik veri kullanıldı)", "Ürün ve depo tanımı yönetim ekranı (tanımlar veritabanından yönetilir; istemci yazamaz)", "Parti/seri/son kullanma tarihi takibi"]]],
      [4819, 4819], { size: 19 }),
    SP(100),
    H2("1.4 Temel varsayımlar"),
    table(["No", "Varsayım", "Gerekçe / etkisi"],
      [["V-01", "İşletme iki depodan oluşur: Ana Depo (A-01-01, A-01-02, A-02-01) ve Bakım-Onarım Ara Deposu (B-01-01, B-01-02); raflar bu şekilde dağıtılmıştır (varsayım).", "Transfer ve depo yetkisi senaryolarını anlamlı kılar. Veri sentetiktir."],
       ["V-02", "Her ürünün bir temel birimi (adet, kg, lt) ve isteğe bağlı alternatif birimleri (koli, palet, varil) vardır; çarpanlar ürün kartında tanımlıdır.", "Birim hatası senaryosu (SEN-10) için gereklidir."],
       ["V-03", "Personel yalnızca kendisine atanan depolarda işlem yapar; sorumlu tüm depoları görür.", "En az yetki ilkesi (Ödev Bölüm 8)."],
       ["V-04", "Hesabı yönetici uygulamadan oluşturur (hesap pasif doğar); yönetici rol ve depo yetkisi verip etkinleştirene kadar hiçbir veri göremez. Hesap oluşturma Supabase signUp ile yapılır; bu nedenle projede e-posta doğrulaması kapalı olmalıdır (DEPLOY.md).", "Yetkisiz erişim riskini azaltır (SEN-13)."],
       ["V-05", "Kullanıcılar işlem anında internete bağlıdır; bağlantı kopması güvenli yeniden gönderimle yönetilir, çevrimdışı kuyruk yoktur.", "Kapsamı çekirdek işlevlerde tutar."],
       ["V-06", "Sistem tek işletme (tek kiracı) içindir.", "Çok kiracılı yapı kapsam dışı."]],
      [800, 5200, 3638], { size: 18 }),
  ];
}

function s2() {
  return [
    H1("2. Paydaşlar ve İhtiyaçları"),
    P("Paydaşlar, sistemi doğrudan kullananlar, çıktısından etkilenenler ve sistemin dayandığı dış servisler olarak ayrıldı. Her paydaşın ihtiyacı en az bir gereksinime bağlanmıştır (Bölüm 3)."),
    table(["Paydaş", "Türü", "Temel ihtiyaçları", "Gereksinim"],
      [["Depo personeli", "Birincil kullanıcı", "Telefondan hızlı giriş/çıkış/transfer; yanlış girişte net ve yönlendirici mesaj; çift kayıt riskinin olmaması; yalnızca kendi deposunu görmek", "F01–F04, F06–F08, F11, F16, F17, N01, N08"],
       ["Depo sorumlusu", "Birincil kullanıcı (yetkili)", "Tüm hareketleri ve kullanıcı bazlı geçmişi izlemek; kritik stok ve geciken transfer uyarısı; sayım farkını gerekçeyle düzeltmek; transferi gerekçeyle iptal etmek", "F09, F10, F12–F14"],
       ["Yönetici", "Birincil kullanıcı (izleme ve yönetim)", "Kullanıcı hesabı oluşturmak/pasife almak, rol ve depo yetkisi vermek; tüm stok, hareket, rapor ve uyarıları izlemek. Stok işlemi YAPAMAZ", "F12–F14, F18–F21"],
       ["Üretim / sevkiyat birimi", "Dolaylı (talep eden)", "Malzemenin sistemde göründüğü miktarda gerçekten bulunması", "F11, N04"],
       ["Satın alma / tedarik", "Dolaylı", "Kritik seviyeye inen ürünlerden zamanında haberdar olmak", "F13"],
       ["İşletme yönetimi / denetim", "Dolaylı", "Silinemeyen, kimin ne yaptığını gösteren hareket kaydı", "F12, N05"],
       ["Sistem yöneticisi (veritabanı)", "Destek", "Ürün/depo tanımlarını ve ilk yönetici hesabını veritabanından yönetmek; anahtar yönetimi", "F02, N03"],
       ["Kimlik doğrulama servisi (Supabase Auth)", "Dış sistem", "E-posta/şifre doğrulaması ve oturum belirteci (JWT) üretimi", "F01"]],
      [1900, 1500, 4538, 1700], { size: 18, zebra: true }),
  ];
}

function s3() {
  const f = [
    ["F01", "Kullanıcı e-posta ve şifre ile giriş yapar; oturum açmadan hiçbir veri veya işlem kullanılamaz.", "Zorunlu"],
    ["F02", "Dört rol bulunur: **depo personeli**, **depo sorumlusu**, **satın alma personeli** ve **yönetici**; yetkiler role göre ayrışır (Bölüm 3.5 yetki matrisi). Yönetici yalnızca izler ve kullanıcıları yönetir; stok işlemi yapamaz.", "Zorunlu"],
    ["F03", "Personel yalnızca atandığı depoların raflarında işlem yapabilir; sorumlu tüm depolarda yapabilir.", "Zorunlu"],
    ["F04", "Ürün kodu, adı veya barkod metni ile arama yapılır; sonuç bulunamazsa açıklayıcı mesaj verilir.", "Zorunlu"],
    ["F05", "Ürün tanımı (kod, ad, açıklama, ölçü birimi, kritik seviye) ve depo/raf tanımları veritabanından yönetilir; hiçbir kullanıcı rolü tarayıcıdan ürün/depo yazamaz.", "Zorunlu"],
    ["F06", "Stok girişi: raf, ürün, miktar, birim ve isteğe bağlı açıklama ile kaydedilir.", "Zorunlu"],
    ["F07", "Stok çıkışı: mevcut stoktan fazla çıkış yapılamaz.", "Zorunlu"],
    ["F08", "Depo/raf transferi iki aşamalıdır: başlatılınca ürün kaynaktan düşer ve “yolda” olur; hedef depo teslim alınca hedef rafa eklenir.", "Zorunlu"],
    ["F09", "Sorumlu, teslim alınmayan transferi gerekçe yazarak iptal eder; ürün kaynak rafa iade edilir.", "Zorunlu"],
    ["F10", "Sorumlu sayım değerini girer; fark gerekçeyle düzeltme hareketi olarak kaydedilir.", "Zorunlu"],
    ["F11", "Ürünün raf bazlı güncel stoku, toplamı ve yoldaki miktarı sorgulanır.", "Zorunlu"],
    ["F12", "Tüm stok değişiklikleri hareket geçmişinde işlemi yapan kullanıcıyla listelenir; tarih aralığı, kullanıcı, ürün, depo ve işlem türüne göre filtrelenir. Personel yalnız kendi hareketlerini, sorumlu ve yönetici tümünü görür.", "Zorunlu"],
    ["F13", "Toplam stok kritik seviyenin altına/eşitine inen ürünler sorumluya uyarı olarak gösterilir.", "Zorunlu"],
    ["F14", "24 saatten uzun süredir “yolda” olan transferler sorumluya uyarı olarak gösterilir.", "Ek"],
    ["F15", "Alternatif birimler (koli, palet, varil…) ürünün temel birimine çarpanla çevrilir; tanımsız birim reddedilir.", "Zorunlu"],
    ["F16", "Kaydetmeden önce raf, ürün ve miktarı gösteren özet/onay ekranı sunulur.", "Ek"],
    ["F17", "Her hata mesajı ne olduğunu ve kullanıcının ne yapacağını söyler; başarılı işlemde yeni bakiye gösterilir.", "Zorunlu"],
    ["F18", "Yönetici kullanıcı hesabı oluşturur, pasife alır, rol atar ve personele depo yetkisi verir; kendi hesabını kilitleyemez. Yeni hesap pasif doğar.", "Zorunlu"],
    ["F19", "Dashboard role özeldir: toplam ürün, birim bazında stok, depo bazında stok, günlük giriş/çıkış, bekleyen ve geciken transferler, kritik ürünler, son işlemler; grafikler; veriler gerçek veritabanından gelir.", "Zorunlu"],
    ["F20", "Yönetici raporları: birim/depo bazında stok, kullanıcı bazında işlem sayıları, kritik stok, son transferler; yazdırılabilir.", "Zorunlu"],
    ["F21", "Her alt sayfada üst çubukta Geri tuşu, mobilde daralan menü, bildirim zili ve kullanıcı bilgisi bulunur.", "Zorunlu"],
  ];
  const n = [
    ["N01", "Mobil uyum", "Telefon ekranında kullanılabilir; dokunma hedefleri ≥ 48 px; alt gezinme çubuğu; tek elle kullanım."],
    ["N02", "Kalıcılık", "Tüm veri PostgreSQL’de saklanır; uygulama kapatılıp açıldığında korunur."],
    ["N03", "Güvenlik", "Row Level Security, en az yetki ilkesi; istemcide yalnızca yayınlanabilir anahtar; gizli/service-role anahtarı kullanılmaz; GitHub’a anahtar konmaz."],
    ["N04", "Veri tutarlılığı ve eşzamanlılık", "Stok hiçbir koşulda negatif olmaz; eşzamanlı işlemler satır kilidiyle seri hale gelir; stok = hareket defteri toplamı."],
    ["N05", "İzlenebilirlik", "Hareket kayıtları değiştirilemez/silinemez (append-only); düzeltmeler de yeni kayıttır."],
    ["N06", "Erişilebilirlik", "Görünür odak halkası, yeterli renk karşıtlığı, azaltılmış hareket tercihine saygı."],
    ["N07", "Performans", "Aramalar en fazla 8 sonuç döndürür, ilgili alanlar indekslidir. Yerel ortamda ölçülmüştür (Bölüm 9.5b); bulut ve mobil ağ üzerinde ölçülmemiştir."],
    ["N08", "Dayanıklılık", "Bağlantı kopması veya zaman aşımında işlem aynı anahtarla güvenle yeniden gönderilebilir."],
    ["N09", "Test edilebilirlik", "İş kuralları tek yerde (veritabanı fonksiyonları) toplanır ve otomatik testlerle doğrulanır."],
    ["N10", "Kullanılabilirlik", "Türkçe arayüz; sade, işlem odaklı etiketler; hata durumunda yönlendirme."],
    ["N11", "Kurumsal görünüm", "Lacivert, mavi ve beyaz ağırlıklı palet; sol navigasyon menüsü; büyük dokunma hedefleri; metin/zemin çiftleri WCAG AA kontrastı."],
  ];
  const ik = [
    ["IK-01", "Stok miktarı sıfırın altına düşemez (uygulama kuralı + veritabanı CHECK kısıtı)."],
    ["IK-02", "Her stok değişikliği tam bir hareket kaydı üretir (kim, ne zaman, ne kadar, sonraki bakiye); kayıt değiştirilemez."],
    ["IK-03", "Bir (ürün, raf) için stok miktarı, o çiftin hareket farklarının toplamına eşittir."],
    ["IK-04", "Miktar yalnızca ürünün tanımlı birimlerinde girilebilir; kesirli miktar yalnızca kesir izni olan ürünlerde (kg, lt) geçerlidir."],
    ["IK-05", "Miktar 0’dan büyük ve en fazla 1.000.000 olmalıdır (yazım hatası koruması)."],
    ["IK-06", "Aynı kullanıcı ve aynı işlem anahtarı ile gelen istek yalnızca bir kez uygulanır; aynı anahtar farklı içerikle kullanılırsa reddedilir (E_KEY_REUSED)."],
    ["IK-07", "Transferde kaynak ve hedef raf farklı ve aktif olmalıdır; pasif raf/depoya işlem yapılamaz."],
    ["IK-08", "Transfer yoldayken ürün kaynak stoktan düşer; hedefe ancak teslim alınınca eklenir; kaynak + hedef + yolda toplamı sabittir."],
    ["IK-09", "Transferi yalnızca hedef depo yetkisi olan kullanıcı teslim alabilir; zaten teslim alınmış transfer tekrar stok eklemez."],
    ["IK-10", "Sayım düzeltmesi ve transfer iptali yalnızca sorumlu tarafından, gerekçe yazılarak yapılabilir."],
    ["IK-15", "Stok girişi, çıkışı, transfer başlatma ve teslim alma YALNIZCA depo personeli tarafından yapılır; sorumlu ve yönetici bu işlemleri yapamaz."],
    ["IK-16", "Personel yalnızca kendi stok hareketlerini görür; sorumlu ve yönetici tüm hareketleri kullanıcı adlarıyla görür."],
    ["IK-11", "Personel yalnızca kendisine atanmış depolarda işlem yapabilir."],
    ["IK-12", "Yeni hesap pasif doğar ve rolü her zaman ‘personel’dir; rol, etkinleştirme ve depo yetkisi yalnızca yönetici tarafından değiştirilir; istemciden gelen rol bilgisi dikkate alınmaz; kimse kendi hesabını değiştiremez."],
    ["IK-13", "Toplam stok ≤ kritik seviye ise ürün sorumluya kritik olarak gösterilir."],
    ["IK-14", "24 saatten uzun süredir ‘yolda’ olan transfer geciken sayılır."],
  ];
  return [
    H1("3. Gereksinimler"),
    H2("3.1 İşlevsel gereksinimler"),
    table(["No", "Gereksinim", "Öncelik"], f.map((r) => [{ t: "GER-" + r[0], bold: true }, r[1], r[2]]), [1000, 7438, 1200], { size: 18, zebra: true }),
    H2("3.2 İşlevsel olmayan gereksinimler"),
    table(["No", "Nitelik", "Gereksinim"], n.map((r) => [{ t: "GER-" + r[0], bold: true }, r[1], r[2]]), [1000, 2100, 6538], { size: 18, zebra: true }),
    H2("3.3 İş kuralları"),
    table(["No", "Kural"], ik.map((r) => [{ t: r[0], bold: true }, r[1]]), [1000, 8638], { size: 18, zebra: true }),
    H2("3.4 Başarı ve kabul ölçütleri"),
    P("Aşağıdaki ölçütlerin her biri otomatik bir testle doğrulanmıştır (Bölüm 9 ve Ek A). Canlı ortamda ise ekip tarafından yeniden gösterilecektir."),
    table(["No", "Kabul ölçütü", "Kural", "Test"],
      [["KO-01", "Stoktan büyük çıkış reddedilir; stok ve hareket sayısı değişmez; kullanıcıya mevcut ve istenen miktar gösterilir.", "IK-01", "TC-03, TC-25, API-03"],
       ["KO-02", "Aynı işlem anahtarıyla art arda veya eşzamanlı 10 istek gönderilse bile stok yalnızca bir kez değişir.", "IK-06", "TC-04, TC-05, API-04"],
       ["KO-03", "Aynı son stok için iki kullanıcı eşzamanlı çıkış yapınca biri başarılı, diğeri reddedilir; stok negatif olmaz.", "IK-01, IK-03", "TC-06, TC-07, API-13"],
       ["KO-04", "Transfer yoldayken toplam stok (raf + yolda) sabit kalır; teslimden sonra hedef artar; ikinci teslim alma stok eklemez.", "IK-08, IK-09", "TC-08, TC-09, API-10"],
       ["KO-05", "Personel sayım düzeltmesi ve transfer iptali yapamaz; sorumlu gerekçeyle yapabilir.", "IK-10", "TC-11, TC-18, API-11"],
       ["KO-06", "Personel, atanmadığı depoda işlem yapamaz ve o deponun stokunu göremez.", "IK-11", "TC-15, TC-23, API-09"],
       ["KO-07", "İstemci tablolara doğrudan yazamaz, kendi rolünü yükseltemez; anonim erişim yoktur; yeni hesap pasif doğar.", "IK-12", "TC-20, TC-21, TC-22, TC-27, TC-31, API-06–08"],
       ["KO-08", "Hareket kayıtları tablo sahibi dahil değiştirilemez; test sonunda her stok satırı hareket toplamına eşittir.", "IK-02, IK-03", "TC-24, TC-26, API-14"],
       ["KO-09", "Geçersiz birim, kesirli adet, 0/negatif/aşırı büyük miktar reddedilir; geçerli alternatif birim doğru çevrilir.", "IK-04, IK-05", "TC-12, TC-13, API-02"],
       ["KO-10", "Yanıt alınamayan işlem ‘belirsiz’ olarak sınıflanır ve aynı anahtarla tekrar gönderilince çift kayıt oluşmaz; aynı anahtar farklı içerikle reddedilir.", "IK-06", "API-04, API-05, TC-28"],
       ["KO-11", "Yalnız yönetici hesap etkinleştirip rol ve depo atayabilir; kendi hesabını değiştiremez.", "IK-12", "TC-31, SD-14, API-16"],
       ["KO-12", "Yönetici ve sorumlu stok girişi/çıkışı/transfer yapamaz; yönetici sayım ve iptal de yapamaz.", "IK-15", "SD-12, API-15"],
       ["KO-13", "Personel yalnız kendi hareketlerini görür; sorumlu ve yönetici hepsini görür.", "IK-16", "SD-09, API-17"],
       ["KO-14", "Seed verisi istem örneğini sağlar: Rulman 6204 A-01-02 stoku 60; 10 çıkış sonrası 50; 3 kritik ürün; 24 saati aşmış transfer.", "—", "SD-04, SD-05, SD-06"]],
      [800, 5338, 1300, 2200], { size: 18, zebra: true }),
  ];
}

const SC = [
  { id: "SEN-01", ad: "Ürün kodu yanlış / ürün bulunamıyor", src: "Ödev örneği",
    tetik: "Personel hatalı kod (ör. RLM-9999) yazar ya da ürün pasif/silinmiştir.",
    bilir: "Aranan metne uyan aktif ürün yok. Kodun yazım hatası mı yoksa henüz kartı açılmamış yeni ürün mü olduğunu bilmez.",
    gorur: "Sarı uyarı: “Bu kodla ürün bulunamadı. Kodu kontrol edin ya da ürün adının bir kısmını yazın.” İşlem formu açılmaz.",
    engel: "Ürün seçilmeden devam edilemez. Sunucu tarafında da geçersiz ürün E_PRODUCT_NOT_FOUND ile reddedilir.",
    kayit: "Stok ve hareket kaydı oluşmaz.", kim: "İşlemi yapan kullanıcı (ekranda). Yeni ürünse sorumlu ürün kartı açar (GER-F05).",
    guvenli: "Hiçbir veri değişmediği için sistem aynı durumda kalır; kullanıcı yeniden arar.",
    ilgili: "GER-F04, IK-05", test: "TC-14, API-01", canli: "Evet" },
  { id: "SEN-02", ad: "Çıkış miktarı mevcut stoktan büyük", src: "Ödev örneği",
    tetik: "Personel 99999 adet çıkış girer (yazım hatası veya gerçek eksiklik).",
    bilir: "Rafın güncel stoğunu (kilitli satırdan okur). Fiziksel gerçeği bilmez.",
    gorur: "Kırmızı uyarı: “Yetersiz stok, işlem yapılmadı. Miktarı düşürün veya sayım yapın. Mevcut: 65, istenen: 99999.”",
    engel: "Engellenir (E_INSUFFICIENT_STOCK). Uygulama kuralına ek olarak veritabanı CHECK(quantity ≥ 0) son savunma hattıdır.",
    kayit: "Kayıt oluşmaz; işlem tamamen geri alınır.", kim: "Kullanıcı. Fiziksel fark şüphesi varsa sorumlu sayım yapar (SEN-07).",
    guvenli: "Stok değişmez; kullanıcı miktarı düzeltip tekrar dener.", ilgili: "GER-F07, IK-01", test: "TC-03, TC-25, API-03", canli: "Evet" },
  { id: "SEN-03", ad: "Aynı stok hareketi yanlışlıkla iki kez gönderiliyor", src: "Ödev örneği",
    tetik: "Çift dokunma, bağlantı sonrası otomatik yeniden deneme, sayfa yenileme.",
    bilir: "Aynı kullanıcı + aynı işlem anahtarı (UUID) ile daha önce kayıt var mı. Kullanıcının iki işlemi bilerek mi yaptığını bilmez; bu yüzden anahtar formu açtığında üretilir ve başarıya kadar sabit kalır.",
    gorur: "Yeşil bilgi: “Bu işlem daha önce kaydedilmişti; tekrar işlenmedi. Güncel bakiye: …”.",
    engel: "Hata verilmez; ikinci istek önceki sonucu döndürür (idempotent), stok yeniden değişmez.",
    kayit: "Tek hareket kaydı (kullanıcı + anahtar üzerinde benzersiz indeks).", kim: "Kullanıcı.",
    guvenli: "Stok yalnızca bir kez değişir. Teslim alma için aynı mantık transfer durumuyla sağlanır.",
    ilgili: "GER-F06–F08, IK-06, IK-09", test: "TC-04, TC-05, TC-09, TC-28, API-04", canli: "Evet" },
  { id: "SEN-04", ad: "İnternet kesiliyor / sunucu yanıtı gecikiyor", src: "Ödev örneği",
    tetik: "Kayıt anında bağlantı kopar veya 15 sn içinde yanıt gelmez.",
    bilir: "İstemci yanıt alamadı; işlemin sunucuda gerçekleşip gerçekleşmediğini bilmez.",
    gorur: "Sarı uyarı: “…işlemin kaydedilip kaydedilmediği belirsiz. Aynı işlemi tekrar göndermek güvenlidir; çift kayıt oluşmaz.” Özet ekranı ve işlem anahtarı korunur. Cihaz çevrimdışıysa üstte şerit görünür.",
    engel: "Uyarı verilir; kullanıcı aynı anahtarla yeniden gönderir.",
    kayit: "Sunucu işlemi yapmışsa tek kayıt vardır; yapmamışsa yeniden gönderimde tek kayıt oluşur.",
    kim: "Kullanıcı.", guvenli: "SEN-03 mekanizması çift kaydı önler. Çevrimdışı kuyruk kapsam dışıdır (sınırlılık).",
    ilgili: "GER-N08, IK-06", test: "API-04, API-05", canli: "Evet (uçak modu ile)" },
  { id: "SEN-05", ad: "İki kullanıcı aynı ürünün son stokunda aynı anda işlem yapıyor", src: "Ödev örneği",
    tetik: "İki personel aynı anda stoğu 10 olan rafdan 8’er adet çıkarır.",
    bilir: "Veritabanı satır kilidi işlemleri sıraya dizer; ikinci işlem birincinin bitmesini bekler ve güncel stokla karar verir.",
    gorur: "Birinci kullanıcı başarı mesajı; ikinci kullanıcı “Yetersiz stok… Mevcut: 2, istenen: 8”.",
    engel: "İkinci işlem reddedilir.", kayit: "Yalnızca başarılı işlemin hareketi.", kim: "Her iki kullanıcı kendi sonucunu görür.",
    guvenli: "Stok ≥ 0 kalır ve hareket toplamıyla eşit olur (kayıp güncelleme yok).",
    ilgili: "GER-N04, IK-01, IK-03", test: "TC-06, TC-07, TC-29, TC-26, API-13 (+ mutasyon testi)", canli: "Evet (iki cihazla)" },
  { id: "SEN-06", ad: "Yanlış depo/raf seçiliyor (yetkisiz veya pasif)", src: "Ödev örneği",
    tetik: "Personel atanmadığı depoda işlem dener veya pasif rafı kullanır.",
    bilir: "Kullanıcının depo ataması ve rafın/deponun aktiflik durumu. Yetkili ama yanlış rafın seçildiğini bilemez.",
    gorur: "Arayüz yalnızca yetkili ve aktif rafları listeler. Doğrudan istekle denenirse: “Bu depoda işlem yetkiniz yok” / “Seçilen raf veya depo pasif”. Onay ekranı seçilen rafı açıkça gösterir.",
    engel: "Yetkisiz ve pasif hedefler engellenir.", kayit: "Kayıt oluşmaz.", kim: "Kullanıcı; yanlış-ama-yetkili raf durumunda sorumlu geçmişten fark eder.",
    guvenli: "Yanlış ama yetkili seçim sistem tarafından saptanamaz; onay ekranı ve geçmiş izleme ile azaltılır, sayım/iade hareketiyle düzeltilir (sınırlılık).",
    ilgili: "GER-F03, IK-07, IK-11", test: "TC-10, TC-15, TC-16, API-09, API-10", canli: "Evet" },
  { id: "SEN-07", ad: "Fiziksel stok ile sistem stoku uyuşmuyor", src: "Ödev örneği",
    tetik: "Sorumlu sayım yapar; rafta sistemden farklı miktar bulur.",
    bilir: "Sistem stoğunu; fiziksel miktarı yalnızca sorumlu girer.",
    gorur: "Ekranda fark hesaplanır: “Fark: -12.5 lt. Gerekçe yazmanız gerekir.”",
    engel: "Gerekçesiz fark reddedilir (E_REASON_REQUIRED). Personel yapamaz.",
    kayit: "Sayım kaydı (sistem/sayılan/fark/gerekçe/kullanıcı) + ‘sayım düzeltme’ hareketi.", kim: "Sorumlu; hareket geçmişinde herkesçe izlenebilir.",
    guvenli: "Eski kayıtlar silinmez; düzeltme de yeni, izlenebilir bir hareket olur.", ilgili: "GER-F10, IK-10", test: "TC-18, API-11", canli: "Evet" },
  { id: "SEN-08", ad: "Transfer başlatılıyor ancak hedef depo teslim almıyor", src: "Ödev örneği",
    tetik: "Hedef depo ürünü teslim almaz veya unutur.",
    bilir: "Transferin ‘yolda’ olduğunu ve başlama zamanını.",
    gorur: "Sorumlu ana ekranda “N transfer 24 saatten uzun süredir yolda”; transfer listesinde uyarı; stok sorgusunda “Yolda: X (rafa dahil değil)”.",
    engel: "Uyarı verilir; sorumlu gerekçe yazarak iptal edebilir.",
    kayit: "Başlatmada ‘transfer çıkış’; iptalde ‘transfer iade’ hareketi; durum ‘iptal’.", kim: "Sorumlu (uyarı), hedef personel (liste).",
    guvenli: "Ürün kaybolmaz: kaynak + hedef + yolda toplamı sabittir; iptalde kaynak rafa döner.", ilgili: "GER-F08, F09, F14, IK-08, IK-09, IK-14", test: "TC-08–TC-11, API-10", canli: "Evet" },
  { id: "SEN-09", ad: "Yetkisiz kullanıcı stok düzeltmesi yapmaya çalışıyor", src: "Ödev örneği",
    tetik: "Personel sayım düzeltmesi veya transfer iptali dener (arayüz gizler; doğrudan istekle denenebilir).",
    bilir: "Kullanıcının rolü (veritabanında, istemciden bağımsız).",
    gorur: "“Bu işlem yalnızca depo sorumlusu tarafından yapılabilir.” Menüde ilgili ekranlar personele gösterilmez.",
    engel: "Engellenir (E_FORBIDDEN_ROLE).", kayit: "Kayıt oluşmaz.", kim: "Kullanıcı.", guvenli: "Yetki kontrolü arayüze değil, veritabanı fonksiyonuna dayanır.",
    ilgili: "GER-F02, F09, F10, IK-10", test: "TC-11, TC-18, API-11", canli: "Evet" },
  { id: "SEN-10", ad: "Ürünün ölçü birimi yanlış kullanılıyor", src: "Ödev örneği",
    tetik: "Tanımsız birim (ör. rulman için ‘varil’) veya adet için kesirli miktar (1,5 adet).",
    bilir: "Ürünün temel birimi, alternatif birimleri ve çarpanları, kesir izni.",
    gorur: "Birim listesi yalnız tanımlı birimleri gösterir (“koli (=20 adet)”). Hatalıysa: “Bu ürün için seçilen birim tanımlı değil” / “kesirli adet girilemez”.",
    engel: "Tanımsız birim ve kesirli adet reddedilir; geçerli alternatif birim temel birime çevrilir (2 koli = 40 adet).",
    kayit: "Girilen miktar ve birim ile temel birimdeki değişim birlikte saklanır.", kim: "Kullanıcı.",
    guvenli: "Geçerli ama yanlış birim (10 koli yerine 10 adet) saptanamaz; onay ekranı birimi büyük yazar (sınırlılık).", ilgili: "GER-F15, IK-04", test: "TC-12, TC-08, API-02", canli: "Evet" },
  { id: "SEN-11", ad: "Hatalı miktar girişi: 0, negatif, boş, aşırı büyük", src: "Ekip",
    tetik: "Dokunmatik klavyede yanlış tuşlama (ör. 5000000 yerine 50).", bilir: "Miktar sınırları (0 < q ≤ 1.000.000).",
    gorur: "“Miktar sıfırdan büyük bir sayı olmalı” (istemci) ve “Miktar geçersiz…” (sunucu).", engel: "Engellenir (E_BAD_QTY).", kayit: "Yok.", kim: "Kullanıcı.",
    guvenli: "İstemci kontrolü atlansa da sunucu aynı kuralı uygular.", ilgili: "IK-05", test: "TC-13", canli: "Evet" },
  { id: "SEN-12", ad: "Oturum süresi doldu / hesap pasife alındı", src: "Ekip",
    tetik: "JWT süresi dolar, imzası bozulur veya sorumlu hesabı pasife alır.", bilir: "Geçerli JWT ve profil aktifliği.",
    gorur: "Giriş ekranına yönlendirme; işlem denenirse “Oturumunuz geçersiz veya hesabınız pasif. Yeniden giriş yapın.”", engel: "Engellenir (E_UNAUTHENTICATED / HTTP 401).", kayit: "Yok.", kim: "Kullanıcı.",
    guvenli: "Her RPC’nin ilk adımı kimlik ve aktiflik kontrolüdür.", ilgili: "GER-F01, IK-12", test: "TC-19, API-08", canli: "Evet" },
  { id: "SEN-13", ad: "İstemci kurcalaması: doğrudan tablo yazma, rol yükseltme, anonim erişim, kendi kendine kayıt", src: "Ekip",
    tetik: "Kötü niyetli veya meraklı kullanıcı tarayıcı konsolundan REST/RPC çağrısı yapar; yayınlanabilir anahtarı bilir.", bilir: "Kimlik (JWT) ve rol; istemciye güvenmez.",
    gorur: "İstekler HTTP 401/403/404 ile reddedilir; arayüzde karşılığı yoktur.", engel: "Stok, hareket, transfer, sayım ve profil tablolarına yazma yetkisi yoktur; iç fonksiyonlar çağrılamaz; yeni hesap pasif doğar.",
    kayit: "Veri değişmez.", kim: "Yok (sistem sessizce reddeder).", guvenli: "Savunma katmanları: GRANT/REVOKE → RLS → fonksiyon içi yetki → CHECK/tetikleyici.",
    ilgili: "GER-N03, IK-12", test: "TC-20, TC-21, TC-22, TC-27, TC-31, API-06, API-07, API-08", canli: "Evet (konsol ile)" },
  { id: "SEN-14", ad: "Transferde kaynak ve hedef raf aynı", src: "Ekip",
    tetik: "Kullanıcı yanlışlıkla aynı rafı iki yerde seçer.", bilir: "Raf kimlikleri.",
    gorur: "Hedef listesi kaynak rafı hariç tutar; doğrudan denenirse “Kaynak ve hedef konum aynı olamaz.”", engel: "Engellenir (E_SAME_LOCATION) + veritabanı CHECK.", kayit: "Yok.", kim: "Kullanıcı.",
    guvenli: "Anlamsız transfer oluşmaz.", ilgili: "IK-07", test: "TC-17", canli: "Evet" },
  { id: "SEN-15", ad: "Stok kritik seviyeye iniyor", src: "Ekip",
    tetik: "Çıkış sonrası toplam stok, ürünün kritik seviyesine eşit veya altına düşer.", bilir: "Ürün başına kritik seviye ve tüm depolardaki toplam stok.",
    gorur: "Sorumlu ve yönetici panelinde “Kritik stok” listesi ve bildirim zili; stok sorgusunda kırmızı uyarı. Personel bu uyarıyı görmez (yalnızca kendi depolarını gördüğü için toplam yanıltıcı olurdu).",
    engel: "İşlem engellenmez; yalnızca uyarı.", kayit: "Ek kayıt gerekmez (hesaplanan görünüm).", kim: "Sorumlu (tedarik talebi başlatabilir; satın alma kapsam dışı).",
    guvenli: "Uyarı görünümü yalnız sorumluya döner.", ilgili: "GER-F13, IK-13", test: "TC-23, API-09", canli: "Evet" },
  { id: "SEN-16", ad: "Ürün/depo tanımını tarayıcıdan değiştirme denemesi", src: "Ekip",
    tetik: "Herhangi bir kullanıcı REST çağrısıyla ürün eklemeyi veya güncellemeyi dener (ürün/depo tanımları veritabanından yönetilir).", bilir: "Yazma yetkisinin hiçbir rolde bulunmadığını (GRANT yok, RLS yazma politikası yok).",
    gorur: "İstek HTTP 403 / 42501 ile reddedilir; arayüzde karşılığı yoktur.", engel: "Engellenir.", kayit: "Yok.", kim: "Yok (sessiz ret).", guvenli: "Katalog bütünlüğü korunur.", ilgili: "GER-F05, N03", test: "API-12, SD-15", canli: "Evet (konsol ile)" },
  { id: "SEN-17", ad: "Yönetici veya sorumlu stok işlemi yapmaya çalışıyor", src: "Ekip",
    tetik: "Yönetici stok girişi/çıkışı/transfer/sayım/iptal, sorumlu stok girişi/çıkışı/teslim alma dener (yalnız personel yapabilir; yönetici yalnız izler).", bilir: "Kullanıcının rolü (veritabanında).",
    gorur: "“Bu işlemi yapma yetkiniz yok. Rolünüz bu işleme izin vermiyor.” Menüde ilgili ekranlar gösterilmez.", engel: "Engellenir (E_FORBIDDEN_ROLE).", kayit: "Yok; stok değişmez.", kim: "Kullanıcı.", guvenli: "Rol kontrolü her RPC’nin ilk adımıdır.", ilgili: "GER-F02, IK-15", test: "SD-12, API-15", canli: "Evet" },
  { id: "SEN-18", ad: "Personel başka personelin hareketlerini görmeye çalışıyor", src: "Ekip",
    tetik: "Personel hareket geçmişini filtreler veya doğrudan sorgular.", bilir: "Hareket kaydının sahibi (user_id) ve çağıranın rolü.",
    gorur: "Yalnızca kendi hareketleri listelenir; başka kullanıcının işlemleri hiç gelmez. Sorumlu ve yönetici tümünü kullanıcı adlarıyla görür.", engel: "Satır düzeyinde güvenlik (RLS) başkasının satırlarını döndürmez.", kayit: "Yok.", kim: "Yok.", guvenli: "Veri sızıntısı olmaz.", ilgili: "GER-F12, IK-16", test: "SD-09, API-17", canli: "Evet (iki personel hesabıyla)" },
];

function roleMatrix() {
  const y = "✔", n = "✘";
  return [
    H2("3.5 Kullanıcı rolleri ve yetki matrisi"),
    P("Yetkiler arayüzde gizlenmekle kalmaz, **veritabanında (RLS, GRANT ve fonksiyon içi rol kontrolü) zorunlu kılınır**; yetkisiz bir REST isteği de reddedilir (TC-20, API-06…08, SD-12)."),
    table(["Yetenek", "Depo Personeli", "Depo Sorumlusu", "Yönetici"],
      [["Kendi hesabıyla giriş yapmak", y, y, y],
       ["Yetkili depoyu / tüm depoları görüntülemek", "Yalnız atandığı depo", "Tüm depolar", "Tüm depolar"],
       ["Ürün arama, stok ve raf görüntüleme", y, y, y],
       ["Stok girişi / stok çıkışı", y, n, n],
       ["Transfer başlatmak / kendi deposuna gelen transferi teslim almak", y, n, n],
       ["Transferi gerekçeyle iptal etmek", n, y, n],
       ["Sayım yapmak ve farkı gerekçeyle düzeltmek", n, y, n],
       ["Hareket geçmişi", "Yalnız kendi hareketleri", "Tüm hareketler (kullanıcı adlarıyla)", "Tüm hareketler (kullanıcı adlarıyla)"],
       ["Kritik stok ve 24 saati aşan transfer uyarıları", n, y, y],
       ["Yönetici raporları", n, n, y],
       ["Kullanıcı hesabı oluşturma/pasife alma, rol ve depo yetkisi", n, n, y],
       ["Ürün ve depo tanımlarını yönetmek", "Veritabanı (hiçbir rol tarayıcıdan yazamaz)", "Veritabanı", "Veritabanı"]],
      [3800, 1900, 1900, 2038], { size: 17, zebra: true }),
    SP(120),
  ];
}

function s4() {
  const out = [
    H1("4. Alternatif ve Kötü Durum Senaryoları"),
    P("Ödevin verdiği 10 örnek senaryonun **tamamı** (SEN-01…SEN-10) ve ekibin türettiği **8 ek senaryo** (SEN-11…SEN-18) analiz edilmiştir; toplam 18 senaryo vardır (en az 10 şartı karşılanır). Her senaryo Ödev Bölüm 4’teki yedi soruya yanıt verir ve ilgili gereksinim ile test numarasına bağlanır. Test numaraları Ek A’dadır."),
    table(["Senaryo", "Kaynak", "Kritik?", "Gereksinim", "Test", "Canlıda gösterilebilir"],
      SC.map((s) => [{ t: s.id + " " + s.ad, bold: true }, s.src, ["SEN-02", "SEN-03", "SEN-05", "SEN-08", "SEN-13"].includes(s.id) ? "Yüksek" : "Orta", s.ilgili, s.test, s.canli]),
      [2900, 900, 800, 1750, 2000, 1288], { size: 16, zebra: true }),
    SP(120),
  ];
  SC.forEach((s) => {
    out.push(kv(`${s.id} – ${s.ad}  (${s.src})`, [
      ["Ne tetikledi?", s.tetik], ["Sistem neyi biliyor / bilmiyor?", s.bilir], ["Kullanıcı ne görür?", s.gorur], ["Engellenir mi, uyarı mı?", s.engel],
      ["Hangi veri kaydedilir?", s.kayit], ["Kim bilgilendirilir?", s.kim], ["Güvenli duruma dönüş", s.guvenli],
      ["İzlenebilirlik", `Gereksinim: ${s.ilgili}  ·  Test: ${s.test}`]], 2400, 7238));
    out.push(SP(140));
  });
  return out;
}

module.exports = { cover, s1, s2, s3, roleMatrix, s4, SC };
