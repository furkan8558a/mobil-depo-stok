---
title: "Savunma Rehberi – Mobil Depo ve Stok Takip Sistemi"
subtitle: "CENG 409 Dönem Projesi · Ekip için çalışma, anlatım ve soru-cevap notları"
lang: tr
---

# 0. Bu belge ne işe yarar?

Ödevde jüri **kodu değil, kararlarınızı** sorgulayacak: "Bu neden böyle? Yapay zekâ mı önerdi, siz neden kabul ettiniz? Bir şey bozulursa ne olur?" Bu rehber, projedeki her önemli kararın **gerekçesini**, kullanılan yöntemlerin **çalışma mantığını** ve olası soruların **cevaplarını** sade bir dille anlatır.

> **Önemli:** Bu belgeyi okumak yetmez. Projeyi bir kez kendi bilgisayarınızda çalıştırın (README), canlı sistemde her kötü durumu kendi elinizle deneyin ve her üye en az bir bölümü başkasına anlatabilsin. Ödev, yapay zekânın ürettiğini **anladığınızı** ölçer.

# 1. Projenin temel mantığı (60 saniyede)

Depoda iki şey birbirinden ayrılır: **stok** (rafta şu an kaç tane var) ve **hareket** (kim, ne zaman, ne kadar değiştirdi). Sistemin kalbi şu tek cümledir:

> **Her stok değişikliği, aynı anda, değiştirilemez bir hareket kaydı bırakır; bir rafın stoku, o rafın bütün hareketlerinin toplamıdır.**

Buradan üç şey çıkar: (1) kayıp veya gizli değişiklik olamaz (denetlenebilirlik); (2) sistem kendi tutarlılığını sınayabilir (stok = hareket toplamı; testimiz bunu kontrol eder); (3) hata düzeltmek için kaydı silmeyiz, **yeni bir düzeltme hareketi** ekleriz.

**Roller:** Personel kendi deposunda giriş/çıkış/transfer yapar. Sorumlu her şeyi görür; ayrıca sayım düzeltmesi, transfer iptali ve ürün kartı açma yetkisi yalnız ondadır.

# 2. Önemli kararlar ve gerekçeleri

| Karar | Gerekçe | Alternatif ve neden seçilmedi |
|---|---|---|
| **İş kuralları veritabanı fonksiyonlarında (RPC)** | Arayüz atlansa bile (tarayıcı konsolu, başka istemci) aynı kurallar uygulanır; kural tek yerde olduğu için test edilir ve çelişmez | Kuralları arayüzde yazmak: kullanıcı atlatabilir, her ekranda tekrar eder |
| **İstemci tablolara doğrudan yazamaz** | Stok/hareket tablolarına yazma yetkisi hiç verilmedi; tek yol fonksiyonlardır | Her tabloya RLS yazma politikası eklemek: daha karmaşık, hata ihtimali yüksek |
| **Transfer iki aşamalı (yolda → teslim alındı)** | Ürün taşınırken ne kaynakta ne hedefte sayılır; kaybolmaz, iki yerde görünmez. Teslim alınmazsa uyarı ve iptal mümkün | Tek adımda taşımak: taşıma sırasındaki kayıp/gecikme izlenemez (SEN-08) |
| **İşlem anahtarı (idempotency key)** | Çift tıklama ve bağlantı kopması sonrası yeniden gönderim stoğu iki kez değiştirmez (SEN-03, SEN-04) | Düğmeyi kilitlemek: sayfa yenileme ve ağ kopmasını çözmez |
| **Satır kilidi (`FOR UPDATE`)** | İki kullanıcı aynı anda aynı stoğa dokunduğunda işlemler sıraya girer (SEN-05) | Sadece `CHECK ≥ 0`: negatifi engeller ama **kayıp güncellemeyi** engellemez (aşağıda) |
| **Hareketler değiştirilemez** | Denetim izi; "kimse geriye dönük oynayamaz" | Düzenlenebilir kayıt: güven ve izlenebilirlik zayıflar |
| **Yeni hesap pasif doğar** | Kayıt açıksa herkes hesap açabilir; hesabın bir şey görebilmesi için sorumlunun onayı gerekir | Varsayılan aktif: kimliği doğrulanmamış biri katalog görürdü (AI-5’te yakalandı) |
| **Yalnızca publishable anahtar istemcide** | Bu anahtar "kimlik" değil "adres" gibidir; asıl koruma RLS + GRANT’tadır. Gizli anahtar istemciye girerse tüm güvenlik atlanır | `service_role` kullanmak: kolay ama güvenlik duvarını kaldırır |
| **Yol A (Next.js + Supabase)** | Kalıcı veri, kimlik, roller ve eşzamanlılık için PostgreSQL güçlü; mobil web arayüzü hazır | Streamlit/Sheets: kilit, kısıt, RLS yok veya zayıf |

# 3. Kullanılan yöntemlerin çalışma prensibi

## 3.1 Defter (ledger) mantığı ve değişmezler
Stok miktarı bir **özet**, hareketler **kaynak gerçektir**. Kural: her (ürün, raf) için `stok = Σ delta`. Testimiz (TC-26, API-14) tüm işlemlerden sonra bu eşitliği hesaplar; bir satır bile uyuşmazsa test kalır. Bu tür "her zaman doğru olmalı" kurallara **değişmez (invariant)** denir.

## 3.2 Kayıp güncelleme ve satır kilidi (en önemli kavram)
Senaryo: raf stoğu 10. İki kişi aynı anda 8 çıkarmak istiyor.

1. Kişi A stoğu okur: 10. Kişi B de okur: 10.
2. A yazar: 10 − 8 = **2**. B yazar: 10 − 8 = **2**. İkisi de "başarılı" görür; oysa 16 adet çıkmış, stok 2 görünüyor.

Bu hata **negatif stok üretmez**, bu yüzden `CHECK (stok ≥ 0)` onu yakalayamaz. Çözüm: okurken satırı **kilitlemek** (`SELECT … FOR UPDATE`). B, A bitene kadar bekler, sonra güncel stoku (2) görür ve reddedilir.
**Kanıt:** Kilidi bilerek kaldırdığımızda testler hatayı gösterdi (stok 394/397, beklenen 400). Zamanlamaya bağlı testler her denemede yakalamadığı için **TC-29** yazıldı: bir oturum satırı kilitleyip stoku 10→3 yaparken ikinci işlem başlar; kilit varsa ikinci işlem **güncel** stoğu (3) görüp reddedilir, yoksa eski stoğu (10) okuyup 2 yazar ve ilk değişikliği ezer. Kilit kaldırıldığında TC-29 **5/5** denemede başarısız oldu. (Rapor Bölüm 9.4; bu testin ilk sürümü mutasyonu yakalayamamıştı, yeniden tasarlandı: AI-9.)

## 3.3 İdempotency (aynı işlem iki kez uygulanmaz)
İstemci, form açılırken rastgele bir kimlik (UUID) üretir ve **başarıya kadar aynı** kullanır. Sunucu "bu kullanıcı + bu kimlik" ikilisini benzersiz indeksle saklar. Aynı kimlik tekrar gelirse yeni işlem yapmaz, **önceki sonucu döndürür**. Eşzamanlı aynı-kimlikli istekler için ek olarak bir *advisory lock* kullanılır (10 eşzamanlı istek → 1 işlem; TC-05).
Neden form açılışında üretilir? Çünkü "bağlantı koptu, işlem oldu mu belli değil" durumunda kullanıcı **aynı ekrandan** tekrar basar; anahtar aynıdır, sonuç güvenlidir. Kullanıcı yeni bir işlem başlatırsa yeni anahtar üretilir.

## 3.4 Güvenlik katmanları (soğan modeli)
Bir isteğin geçmesi gereken katmanlar: **JWT doğrulama (PostgREST) → GRANT/REVOKE (hangi tablo/fonksiyona hakkın var?) → RLS (hangi satırları görürsün?) → fonksiyon içi yetki (rol, depo ataması) → CHECK/tetikleyici (son savunma)**. Bir katman hatalı olsa bile sonraki yakalar. `SECURITY DEFINER` fonksiyonlar, tablo yazma hakkı olmayan kullanıcı adına **kontrollü** yazma yapar: kullanıcı kimliği istemciden değil `auth.uid()` ile alınır.

## 3.5 Birim dönüşümü
Her ürünün bir temel birimi vardır (adet, kg, lt). Alternatif birimler çarpanla tanımlıdır (1 koli = 20 adet). Girilen miktar temel birime çevrilir: `temel = girilen × çarpan`. Stok **her zaman temel birimde** tutulur; böylece farklı birimlerle yapılan işlemler aynı sayıda toplanır. Hem girilen hem çevrilen miktar kaydedilir.

## 3.6 Diyagramlar nasıl okunur?
- **İş akışı:** kim ne yapar (kulvarlar), kırmızı = kötü durum.
- **Süreç akışı:** tetikleyiciden sonuca; kararlar ve oluşan kayıtlar. Veritabanı kulvarı `rpc_stock_out` içindeki kontrol sırasıdır.
- **DFD:** veri nereden gelir, hangi süreçte işlenir, nerede saklanır. **Dengeleme:** bağlam diyagramındaki girdi/çıktılar Seviye-0’da, Seviye-0’dakiler Seviye-1’de aynen bulunur.
- **ER:** tablolar gereksinimlerden türedi (rapor Bölüm 5.5.2); her tablonun "neden var" cevabı var.

# 4. Sonuçlar nasıl yorumlanır?

| Sonuç | Anlamı | Dikkat |
|---|---|---|
| Veritabanı 31/31, seed ve rol 17/17, HTTP 17/17, kalıcılık 1/1, demo 50/50 | İş kuralları, güvenlik ve eşzamanlılık yerel PostgreSQL + PostgREST ortamında beklendiği gibi çalışıyor | Gerçek Supabase bulutunda ve telefonda **henüz denenmedi**; canlı doğrulama ekibe aittir |
| Mutasyon testi (kilit kaldırılınca testler kaldı) | Testler gerçekten hata yakalıyor, "hep geçen" test değil | Sonuç çalıştırmalar arasında değişir (zamanlama); tek bir testin geçmesi kanıt sayılmaz |
| API testinde "sahte geçiş" yakalandı (AI-4) | Test yazarken bile hata olabilir; testleri de sorgulayın | Ağ hatası "reddedildi" sanıldı; doğrulama sıkılaştırıldı |
| Yerel performans ölçümü | Tek istemcide stok girişi p50 2,4 ms / p95 2,7 ms; 10 istemci aynı satıra yazınca ≈ 401 işlem/sn, p95 ≈ 56,0 ms | **Ağ gecikmesi yok**, bulut/mobil değil; yalnız "veritabanı hızlı" demek için yeterli |

# 5. Güçlü yönler

- Analizden teste **izlenebilirlik**: gereksinim → senaryo → diyagram → veri → ekran → kod → test (rapor Bölüm 10).
- **Veri bütünlüğü** üç katmanda savunulmuş ve eşzamanlılık gerçek bağlantılarla sınanmış.
- **Güvenlik tasarımı:** gizli anahtar yok, yazma yetkisi yok, rol istemciden alınmıyor, pasif-varsayılan hesap.
- **Dürüstlük:** yapılmayan işler (canlı yayın, cihaz testi) açıkça "ekip yapacak" olarak işaretli.

# 6. Sınırlılıklar ve geliştirme önerileri (jüri bunları sorar)

- Çevrimdışı çalışma yok (yalnızca güvenli yeniden gönderim). *Öneri:* yerel kuyruk + senkronizasyon.
- Kamera ile barkod/QR okutma yok. *Öneri:* tarayıcı kamera API’si ile.
- Ürün ve depo tanımları için yönetim ekranı yok (istem gereği veritabanından yönetilir). Kullanıcı/rol/depo yetkisi yöneticinin `/users` ekranındadır. *Öneri:* yönetim işlemleri için denetim kaydı.
- Hesap oluşturma `signUp` ile yapıldığı için kayıt açık ve e-posta doğrulaması kapalıdır; yeni hesap pasif doğar. *Öneri:* sunucu tarafında gizli anahtarlı hesap oluşturma yolu.
- Gerçek zamanlı itme (Supabase Realtime) kullanılmadı; veriler her sorguda güncel okunur.
- Yetkili ama yanlış raf veya yanlış (ama geçerli) birim seçimi sistemce bilinemez. *Azaltma:* onay ekranı, geçmiş izleme, düzeltme hareketi.
- Otomatik tarayıcı (uçtan uca arayüz) testi yok. *Öneri:* Playwright.

# 7. Olası sorular ve cevapları

**S1. Neden iş kurallarını arayüzde değil veritabanında yazdınız?**
Arayüz kontrolü kullanıcıyı yönlendirir ama güvenlik sağlamaz; biri tarayıcı konsolundan doğrudan istek atabilir. Kuralları veritabanında tutunca her istemci aynı kurala tabi olur, kural tek yerde olduğu için test edilir. Arayüzde de aynı kontrolleri yaparız, ama yalnızca hızlı geri bildirim için; asıl koruma sunucudadır.

**S2. İki kişi aynı anda son stoğu çıkarmaya çalışırsa ne olur? Bunu nasıl kanıtladınız?**
Veritabanı stok satırını kilitler; ikinci işlem birincinin bitmesini bekler, güncel stoğu görür ve "Yetersiz stok" ile reddedilir. Kanıt: TC-06 ve API-13 (iki gerçek bağlantı), TC-07 (40 eşzamanlı işlem) ve defter mutabakatı (TC-26). Ayrıca kilidi kaldırarak testlerin hatayı yakaladığını gösterdik (mutasyon testi).

**S3. `CHECK (quantity >= 0)` varken neden ayrıca kilide ihtiyaç var?**
`CHECK` yalnızca sonucun negatif olmasını engeller. Yukarıdaki örnekte iki işlem de stoğu 2 yapar; sonuç negatif değildir ama 6 adet "kaybolmuştur" (kayıp güncelleme). Bunu ancak kilit (veya atomik güncelleme) önler. `CHECK` son savunma hattıdır, kilit asıl çözümdür.

**S4. Çift tıklamada ya da internet kopunca stok iki kez düşmez mi?**
Düşmez. İstemci form açılırken bir işlem anahtarı üretir; sunucu aynı kullanıcı + anahtar ikilisini yalnız bir kez işler, tekrarında önceki sonucu döndürür. Kopma durumunda arayüz "belirsiz" uyarısı verir ve aynı anahtarı koruyarak tekrar göndermeyi önerir. Kanıt: TC-04, TC-05, API-04 (yanıt kaybı simülasyonu: sunucu işlemi yaptı ama istemci yanıtı alamadı; tekrar gönderimde stok yalnız bir kez düştü).

**S5. Yayınlanabilir (publishable) anahtar herkesin görebildiği bir yerde. Bu güvenli mi?**
Evet, çünkü o anahtar kimlik/yetki değil, projenin adresini tanıyan bir etikettir. Kullanıcının ne yapabileceğini giriş yaptıktan sonra elindeki JWT ve veritabanındaki GRANT/RLS/fonksiyon kontrolleri belirler. Gerçekten gizli olan secret/service_role anahtarını hiç kullanmadık ve depoya koymadık (rapor Bölüm 7.3). API-06/07/08 ve TC-20/22 bu iddiayı doğrudan dener.

**S6. Rol bilgisini kim belirliyor? Bir kullanıcı kendini sorumlu yapabilir mi?**
Rol `profiles` tablosundadır ve istemcinin bu tabloya yazma yetkisi yoktur; **rolü yalnızca yönetici** `/users` ekranından atayabilir; kimse kendi rolünü/durumunu değiştiremez (TC-31, SD-14). Kayıt sırasında gelen `role` metadata’sı yok sayılır, yeni hesap her zaman "personel" ve **pasif** doğar. Kanıt: TC-20 (rol güncelleme denemesi engellendi), TC-21, TC-27.

**S7. Transferi neden iki aşamalı yaptınız? Tek adım daha basit değil mi?**
Tek adımda ürün "bir yerden diğerine anında" geçer; ama gerçekte araç yoldadır, teslim alınmayabilir, kaybolabilir. İki aşamada ürün kaynaktan düşer ve "yolda" olur; toplam (raf + yolda) sabit kalır, teslim alınmazsa sorumlu iptal edip kaynağa iade eder (SEN-08, IK-08). Test: TC-08–TC-11.

**S8. Sayım düzeltmesini niye sadece sorumlu yapabiliyor ve neden gerekçe zorunlu?**
Sayım düzeltmesi stoğu "kayıt dışı" değiştirmenin en kolay yoludur; kötüye kullanım veya hata riskini azaltmak için yetkili tek role verildi ve her farkın nedeni kayda geçer. Düzeltme eski kaydı silmez, yeni bir hareket ekler. Test: TC-18, API-11.

**S9. Birim hatalarını nasıl yakalıyorsunuz? 10 koli yerine 10 adet girilirse?**
Tanımsız birim ve kesirli adet reddedilir; geçerli alternatif birim çarpanla temel birime çevrilir. Ancak "geçerli ama yanlış" birim (10 koli yerine 10 adet) sistem tarafından bilinemez; bunu onay ekranında birimi açıkça göstererek ve geçmişte izleterek azaltıyoruz. Bunu bir sınırlılık olarak raporladık.

**S10. Veri modelini nasıl çıkardınız? Hazır bir şablondan mı aldınız?**
Hayır; her tablo bir gereksinimden türedi (rapor Bölüm 5.5.2): kullanıcı/rol (F01–F03), ürün ve birimler (F04, F05, F15), stok (F11), hareket defteri (F12, N05), transfer (F08–F09), sayım (F10). Veri bütünlüğü kuralları (CHECK, UNIQUE, tetikleyici) iş kurallarından (IK-01…IK-14) çıktı.

**S11. DFD’lerin birbiriyle tutarlı olduğunu nasıl söylüyorsunuz?**
Dengeleme: bağlam diyagramındaki dış varlıklar ve akışlar Seviye-0’da aynen vardır; Seviye-1’deki alt süreçler (4.1–4.5, 5.1–5.4) ilgili üst sürecin (4.0, 5.0) girdi ve çıktılarıyla örtüşür. Veri depoları (D1–D7) ER diyagramındaki tablolarla eşleşir. Ayrıca Seviye-0 çizerken bir veri deposunun (D3) hiçbir akışa bağlanmadığını fark edip düzelttik.

**S12. Testlerinize neden güveneyim? Hepsi geçiyor.**
Üç nedenle: (1) mutasyon testi: korumayı kaldırınca testler kaldı; (2) testler gerçek eşzamanlı bağlantılarla çalışır; (3) test yazarken kendi hatamızı da yakaladık: ilk HTTP testinde ağ hatası "reddedildi" sayılıp 5 test sahte geçmişti; doğrulamayı sıkılaştırdık (AI-4). Ayrıca testler yalnızca yerel ortamı kapsar; canlı doğrulamayı ayrıca yapıyoruz.

**S13. Yapay zekâ hangi kararları aldı, siz neyi değiştirdiniz?**
AI Development Log’da 14 kayıt var. Örnekler: yapay zekâ güvenlik incelemesinde kendi şemasındaki açığı buldu (aktif doğan hesap) ve biz bunu pasif-varsayılan olarak değiştirdik (TC-27); test betiğindeki sahte geçişleri reddedip düzelttik; hata mesajı tekrarını sadeleştirdik; diyagram yerleşimlerini görsel inceleme sonrası yeniden düzenledik. "Yapay zekâ önerdi" hiçbir kararın gerekçesi değildir; her karar bir gereksinime veya teste bağlanmıştır.

**S14. Sistem büyürse (binlerce ürün, yüzlerce eşzamanlı kullanıcı) ne olur?**
Yalnızca yerelde ölçtük (ağ gecikmesi yok): tek istemcide stok girişi p50 ≈ 2,4 ms, 10 istemci aynı satıra yazınca ≈ 401 işlem/sn ve p95 ≈ 56,0 ms; ölçüm sonunda defter uyumsuzluğu 0. Bulut ve mobil ağda ölçmedik. Kilit yalnızca aynı (ürün, raf) satırı için bekletir; farklı ürünlerde işlemler paralel çalışır. Büyüme için arama ve geçmiş sorgularına sayfalama, ek indeksler ve yük testi gerekir; bunlar geliştirme önerileri arasındadır.

**S15. Hangi kısımları canlıda henüz denemediniz?**
Supabase bulut projesi, Vercel dağıtımı, gerçek giriş (Supabase Auth) akışı, telefon ve ikinci cihaz testleri. Yerelde veritabanı (31 test), seed/rol (17), HTTP katmanı (17), kalıcılık (1) ve demo (50 kontrol) doğrulandı; istemdeki 22 senaryodan 17’si otomatik başarılı, 4’ü kısmen, 1’i yapılmadı; canlı doğrulama listesi rapor Bölüm 9.6’dadır.

# 8. Asansör sunumu (60–90 saniye)

> "Depolarda stok çoğu zaman defter ya da dağınık tablolarla izleniyor; sonuç: raftaki ile kayıttaki uyuşmuyor, kim neyi değiştirdi belli değil, iki kişi aynı anda işlem yapınca çakışıyor. Biz bunun için **telefondan çalışan bir depo ve stok takip sistemi** tasarladık ve geliştirdik. Personel giriş, çıkış ve iki aşamalı transfer yapar; sorumlu sayım farkını gerekçeyle düzeltir, kritik stok ve geciken transferleri izler.
> Sistemin özü şu: **her stok değişikliği silinemeyen bir hareket kaydı bırakır** ve kurallar arayüzde değil veritabanında olduğu için kimse atlayamaz. Çift tıklama stoğu iki kez düşürmez, iki kişi son parçayı aynı anda çıkaramaz, personel kendi yetkisini yükseltemez. Bunların hepsini otomatik testlerle, hatta korumayı bilerek kaldırıp testlerin gerçekten hata yakaladığını göstererek doğruladık. Şimdi canlı gösterelim."

# 9. Canlı demo akışı (≈ 8–10 dakika)

1. **Giriş (personel):** telefondan giriş, ana ekran, yetkili rafları gösterin. *(F01–F03)*
2. **Normal akış:** Rulman 6204 için **çıkış** → özet ekranı → kaydet → yeni bakiye. Geçmişte hareketi gösterin. *(F07, F12, F16)*
3. **Kötü durum 1 – yetersiz stok (SEN-02):** 99999 adet çıkış → hata mesajı, stok değişmedi.
4. **Kötü durum 2 – çift işlem / bağlantı (SEN-03/04):** uçak modunda kaydet → "belirsiz" uyarısı → bağlantıyı aç, **aynı ekrandan** tekrar gönder → stok yalnız bir kez düştü.
5. **Transfer:** ANA/A-01-01 → MAM/M-01-01, 2 koli → "yolda" görünür → stok sorgusunda "yolda: 200" → hedef tarafta teslim al. *(SEN-08, SEN-10)*
6. **Kötü durum 3 – yetkisiz (SEN-09):** personel hesabıyla Sayım/Düzeltme yok; menüde yok ve doğrudan denemede reddedilir.
7. **Sorumlu hesabı:** ana ekranda kritik stok/geciken transfer uyarısı; **sayım düzeltmesi** (fark + gerekçe); transfer iptali. *(SEN-07, F09, F10, F13)*
8. **Kötü durum 4 – eşzamanlılık (SEN-05):** iki cihazdan aynı anda toplamı stoğu aşan çıkış; biri reddedilir.
9. **Kapanış:** raporun test tablosu (Ek A) ve AI Development Log’u kısaca gösterin; sınırlılıkları kendiniz söyleyin.

**Demoda sorulursa:** "Bu ekranı neden böyle tasarladınız?" → eldivenli/tek elle kullanım, büyük hedefler, onay adımı yanlış girişleri yakalar. "Bu hata nasıl önleniyor?" → ilgili senaryo ve test numarasını söyleyin (SEN-xx / TC-xx).

# 10. Teslimden önce ekibin yapacakları (kontrol listesi)

- [ ] Rapordaki ekip bilgilerini, canlı URL’yi, GitHub bağlantısını ve test hesaplarını doldurun.
- [ ] Raporu EDS’deki örnek rapor formatına aktarın (içerik bu belgede tamdır; biçim şablonunuza göre düzenlenmelidir).
- [ ] `docs/DEPLOY.md` adımlarını uygulayın; C-01…C-08 kontrollerini canlıda yapıp sonuçlarını Bölüm 9.6 tablosuna yazın.
- [ ] Canlı ekran görüntülerini Bölüm 6’ya ekleyin.
- [ ] AI Development Log’u kendi gerçek etkileşimlerinizle tamamlayın; "Ekip onayı" sütununu doldurun.
- [ ] Depoyu GitHub’a gönderin; `git log` çıktısını ve `.env` dosyalarının izlenmediğini kontrol edin; gizli anahtar taramasını kendi bilgisayarınızda tekrarlayın.
- [ ] Teslim günü canlı URL, hesaplar ve veritabanı bağlantısını son kez deneyin.
- [ ] Her üye, kendi bölümünü başkasına anlatarak prova yapsın (özellikle S2, S3, S4, S5).


**S16. Yönetici neden stok işlemi yapamıyor?**
İstem yöneticiyi izleme ve yönetim rolü olarak tanımlıyor; stok hareketini üretenler depo personelidir. Böylece denetleyen ile işlem yapan ayrılır (görev ayrılığı). Bu kural arayüzde gizlenmekle kalmaz, her işlem fonksiyonunun ilk adımında rol kontrolüyle zorunlu kılınır; yönetici, sorumlu ve yetkisiz çağrılar `E_FORBIDDEN_ROLE` alır. Test: SD-12, API-15.

**S17. Yönetici hesabı nasıl oluşturuyor? Bu güvenli mi?**
Yönetici ekranı ayrı, oturum tutmayan bir istemciyle Supabase `signUp` çağırır; hesap **pasif** doğar ve yönetici `rpc_user_set_access` ile rol, depo ve aktiflik verene kadar hiçbir şey göremez. Gizli anahtar kullanılmaz. Bedel: kayıtlar açık ve e-posta doğrulaması kapalı olmalıdır; dışarıdan pasif hesap kaydı denenebilir ama zararsızdır. Daha sıkı yol, sunucu tarafında gizli anahtarlı bir API'dir (sonraki geliştirme).

**S18. Personel başka personelin işlemlerini görebilir mi?**
Hayır. Hareket kayıtlarında satır düzeyinde güvenlik yalnız kendi satırlarını döndürür; sorumlu ve yönetici hepsini kullanıcı adlarıyla görür. Test: SD-09, API-17.


## Ek: Transfer ve Satın Alma modülleri (hoca soruları için)

- **Transfer neden 5 aşamalı?** Gerçek depoda ürün raftan çıkınca ve hedefe varınca stok değişir; talep/onay/hazırlık aşamalarında fiziksel hareket yoktur. Bu yüzden stok yalnız *Sevkiyatta* (kaynaktan düşer) ve *Teslim alındı* (hedefe eklenir) adımlarında değişir; arada ürün "Transferdeki Stok"tadır.
- **Satın alma transferden bağımsız mı?** Evet. Ayrı tablolar, ayrı numaralar (TR-xxxx / SA-xxxx). Mal kabul yalnız satın almaya, transfer hareketleri yalnız transfere bağlıdır (test W-10).
- **Stok satın almada ne zaman artar?** Yalnız mal kabulde: teslim alınan − hasarlı. Talep, onay, teklif, sipariş aşamalarında değişmez.
- **Aşama atlanabilir mi / iki kez tıklanırsa?** Hayır. Aşama sırası veritabanı fonksiyonunda satır kilidiyle denetlenir; tekrar tıklama "zaten yapıldı" döner ve stok iki kez değişmez. Yetki arayüzde değil veritabanında zorlanır.
- **Satın Alma Personeli neyi yapamaz?** Stok hareketi, talep onayı, mal kabul. Yalnız tedarikçi, teklif ve sipariş yönetir; tüm stoğu salt okunur görür.
- **Yeni kullanıcı rolü nasıl verilir?** Yönetici, kullanıcı oluştururken rolü ve departmanı seçer; yetkiyi yalnız yönetici verebilir (`rpc_user_set_access`).
- **Dürüst sınırlar:** gerçek Supabase girişi, gerçek telefon testi ve canlı dağıtım ekip tarafından yapılacak; Realtime, çevrimdışı mod ve kamera ile barkod yok.
