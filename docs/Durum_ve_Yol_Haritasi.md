---
title: "SwiftStock – Durum Raporu ve Yol Haritası"
subtitle: "Ödev belgesi ve SwiftStock istemi karşısında: ne yapıldı, ne yapılmadı, bundan sonra ne yapılacak"
lang: tr
---

# 1. Kısa özet

- **Benim tarafımda yapılabilen işler tamamlandı:** veritabanı, güvenlik, uygulama kodu, testler, diyagramlar, rapor, savunma rehberi, kurulum kılavuzu.
- **Yapılamayan işler** (aşağıda "Yapamadıklarım"): Supabase/GitHub/Vercel hesaplarınıza erişimim olmadığı için **canlıya alma**, gerçek Supabase Auth girişi, **gerçek tarayıcı ve telefon testi**.
- **Tamamlanma oranı (hesaplanmış):** SwiftStock isteminin 11 teslim kalemi eşit ağırlıkla sayıldı; tam tamamlananlar 1 puan, kısmen tamamlananlar 0,5 puan, yapılmayan 0 puan: (5 + 5 × 0,5 + 0) / 11 ≈ **%68**. Bu bir ağırlıklı bitiş tahmini değil, şeffaf bir sayımdır; "kısmen" olanların eksiği büyük oranda sizin hesaplarınızla yapılacak adımlardır.
- **Ölçülen test sonucu:** İstemdeki 22 test senaryosundan **17'si otomatik testle başarılı, 4'ü kısmen, 1'i yapılmadı.**

| Teslim kalemi (istem Bölüm 13) | Durum | Not |
|---|---|---|
| 1. Tam çalışan web uygulaması | Kısmen | Kod yazıldı, derlendi (11 sayfa), yerel veritabanı/HTTP testleri geçti; gerçek tarayıcıda ve canlıda denenmedi |
| 2. Mobil uyumlu arayüz | Kısmen | Responsive CSS ve mobil menü hazır; gerçek telefonda denenmedi |
| 3. Gerçek veritabanı ve SQL dosyaları | **Tamam** | `db/01_schema.sql`, `02_seed.sql`, `03_demo_users.sql`; yerel PostgreSQL'de test edildi |
| 4. Rol bazlı güvenlik | **Tamam** | RLS, GRANT, fonksiyon içi rol kontrolü; 3 rol testli |
| 5. Örnek veriler ve demo hesapları | Kısmen | Seed ve demo etkinlik testli; hesapların Supabase Auth'ta sizce oluşturulması gerekir |
| 6. Test raporu | **Tamam** | 22 senaryolu matris + 66 otomatik test |
| 7. ER ve analiz diyagramları | **Tamam** | Use case, iş akışı, süreç akışları, DFD (bağlam/0/1), ER |
| 8. Word formatında rapor | **Tamam** | `Proje_Raporu.docx` (ekip bilgileri ve canlı değerler boş bırakıldı) |
| 9. GitHub kaynak kodu | Kısmen | Yerel git deposu ve commit geçmişi hazır; GitHub'a gönderme sizde |
| 10. Canlı uygulama bağlantısı | **Yapılmadı** | Sizin Supabase ve Vercel hesaplarınızı gerektirir |
| 11. Kurulum ve kullanım rehberi | Kısmen | `DEPLOY.md` yazıldı; sizin uygulayıp doğrulamanız gerekir |

# 2. Ne yaptım — adım adım

1. **İlk Word belgesini (CENG 409 dönem projesi) baştan sona okudum**; metni ve 3 görseli çıkardım. Ödevin bir kod değil **analiz–tasarım–uygulama–test tutarlılığı** istediğini ve üç geliştirme yolu sunduğunu belirledim. Ekip, **Yol A (Next.js + Supabase + Vercel)** seçti.
2. **Veritabanı tasarımı:** 9 tablo, 7 rpc fonksiyonu, RLS politikaları, değiştirilemez hareket defteri, görünümler. İş kuralları veritabanı fonksiyonlarında.
3. **Gerçek test:** yerel PostgreSQL 16 ve PostgREST 16.5 kuruldu; eşzamanlılık testleri gerçek bağlantılarla; kilit bilerek kaldırılarak testlerin etkinliği (mutasyon) kanıtlandı.
4. **Arayüz:** Next.js uygulaması yazıldı, derlendi.
5. **Diyagramlar ve rapor:** kulvarlı iş/süreç akışları, DFD, ER, use case, ekran tasarımları; Word raporu.
6. **Savunma rehberi** ve **yayınlama kılavuzu**.
7. **SwiftStock istemi geldi;** mevcut sistemle karşılaştırdım. Farklar: üç rol (yönetici ayrı), personelin yalnızca kendi hareketlerini görmesi, kapsamlı dashboard, filtreli geçmiş, 6 ürünlü demo veri ve lacivert tema, geri tuşu. Bunların hepsini uyguladım, test ettim ve rapora yansıttım.
8. **Kendi hatalarımı yakaladım ve düzelttim** (AI Development Log'da kayıtlı): sahte geçen test, yeni kayıtların aktif doğması (güvenlik), kilidi yakalamayan test, yanlış eşlenen raf.

# 3. İlk Word belgesi (CENG 409) × durum

| Ödev şartı | Durum | Nerede |
|---|---|---|
| Problem, kapsam, paydaş analizi | Tamam | Rapor Bölüm 1–2 |
| Gereksinimler ve kabul ölçütleri | Tamam | Bölüm 3 (21 işlevsel, 11 işlevsel olmayan, 16 iş kuralı, 14 kabul ölçütü) |
| En az 10 alternatif/kötü durum senaryosu (7 soruyla) | Tamam | Bölüm 4 (18 senaryo; ödevin 10 örneğinin tamamı dahil) |
| İş akış diyagramı | Tamam | Şekil 5.2 |
| Süreç akış diyagramı (kulvarlı) | Tamam | Şekil 5.3a, 5.3b |
| DFD: bağlam, Seviye-0, Seviye-1 | Tamam | Şekil 5.4a–d |
| Veri modeli (gereksinimlerden türetilmiş) | Tamam | Şekil 5.5, Bölüm 5.5.2 |
| UX: ekran akışı, en az 2 hata ekranı | Tamam (wireframe) | Şekil 5.6; **canlı ekran görüntülerini ekip ekleyecek** |
| Çalışan sistem, kalıcı veri, 2+ rol, kötü durumlar | Kod hazır | Canlıda ekip doğrulayacak |
| Canlı URL | **Yapılmadı** | Ekip |
| Güvenlik: gizli anahtar yok, RLS | Tamam | Bölüm 7.3; depo taraması yapıldı |
| GitHub: ≥ 5 anlamlı commit, README | Hazır | ~17 commit yerel; push ekipte |
| Test: ≥ 8 senaryo, eşzamanlılık, 2. cihaz | Otomatik tamam | 66 otomatik test; **2. cihaz testi ekipte** |
| AI Development Log (≥ 5 etkileşim) | Hazır | 14 kayıt; **ekip onay sütununu dolduracak** |
| Rapor ilk sayfalarında link/hesap | Alanlar hazır | Değerler ekipte |
| Asansör sunumu ve canlı demo | Senaryo hazır | `Savunma_Rehberi` Bölüm 8–9 |

# 4. SwiftStock istemi × durum

| İstem bölümü | Durum | Not |
|---|---|---|
| 3 Teknoloji (Next.js/React, Supabase, Vercel, GitHub) | Tamam | **Tailwind CSS kullanılmadı** (düz CSS); gerekçe: bağımlılığı azaltmak; istem alternatif gerekçesine izin veriyor |
| 3.5 Gerçek zamanlı stok güncellemeleri | **Kısmen** | Her sorgu veritabanından anlık okur; **Supabase Realtime (anlık itme) kullanılmadı**, sayfa yenilemesi/yeniden sorguyla güncel görülür |
| 3.8 Geri tuşu | Tamam | Üst çubukta Geri |
| 4A Depo personeli (2 kişi, Türkçe isimler, kendi işlemini görür) | Tamam | Ahmet Yılmaz, Elif Demir; SD-09, API-17 |
| 4B Depo sorumlusu | Tamam | Mehmet Kaya |
| 4C Yönetici (hesap/rol/depo, rapor, izleme; stok işlemi yapamaz) | Tamam | Ayşe Çelik; SD-12, SD-14 |
| Kritik güvenlik şartı (RLS, yetkisiz API reddi) | Tamam | TC-20, API-06/07/08/12, SD-12, SD-15 |
| Modül 1 Giriş (kullanıcı adı/e-posta, rol yönlendirme, pasif hesap) | Kod tamam | Gerçek giriş (GoTrue) canlıda doğrulanacak |
| Modül 2 Dashboard | Tamam | Role özel, grafikli |
| Modül 3 Ürün ve stok sorgulama | Tamam | 6 istem ürünü |
| Modül 4–5 Stok girişi/çıkışı | Tamam | İstem örneği 60 → 50 doğrulandı |
| Modül 6 Transfer | Tamam | Numara, tüm alanlar, 24 sa uyarısı |
| Modül 7 Sayım ve düzeltme | Tamam | Eski/yeni/fark/kullanıcı/tarih/gerekçe |
| Modül 8 Hareket geçmişi + filtreler | Tamam | Filtreler arayüzde; HTTP düzeyinde tek tek test edilmedi |
| Modül 9 Uyarılar | Tamam | `v_alerts` görünümü |
| Veritabanı (notifications tablosu dahil) | Kısmen | **Ayrı `notifications` tablosu yok;** uyarılar anlık üretilen görünüm (gerekçe raporda Bölüm 5.5.4) |
| Transaction, değiştirilemez hareket, idempotency, eşzamanlılık | Tamam | TC-05/06/07/24/28/29 |
| Tasarım: lacivert/mavi/beyaz, sol menü, üst bar, mobilde daralan menü | Tamam | Gerçek tarayıcıda görsel doğrulama yapılmadı |
| Demo veri ve demo hesapları | Tamam / hesap ekipte | Seed testli; şifreler `Demo_Hesaplari.txt` |
| Test (22 senaryo) | 17 / 4 kısmen / 1 yapılmadı | Rapor Bölüm 9.7 |
| Canlıya yayınlama | **Yapılmadı** | Hesaplarınız gerekir |
| Word raporu (14 başlık, diyagramlar, use case) | Tamam | Eşleme tablosu raporun başında |

# 5. Yapamadıklarım ve nedenleri

| İş | Neden yapılamadı | Kim yapacak |
|---|---|---|
| Supabase projesi kurmak, SQL çalıştırmak, kullanıcı oluşturmak | Hesabınıza erişimim yok | Siz (DEPLOY.md Faz 1) |
| GitHub'a göndermek | Hesabınıza erişimim yok | Siz (Faz 3) |
| Vercel ile yayınlamak, canlı URL almak | Hesabınıza erişimim yok | Siz (Faz 4) |
| Gerçek Supabase Auth girişini denemek | Yerel ortamda GoTrue yok | Siz (Faz 5, senaryo 1–3) |
| Gerçek tarayıcıda/telefonda arayüzü denemek, ekran görüntüsü almak | Ortamda tarayıcı kurulamadı | Siz (Faz 5, senaryo 21; Faz 6) |
| Çevrimdışı mod, kamera ile barkod, Realtime | Kapsam dışı / test edilemez | İsteğe bağlı geliştirme |

# 6. Yol haritası (sizin yapacaklarınız)

Ayrıntılı, tıklama düzeyinde anlatım **`DEPLOY.md`** dosyasındadır. Özet sıra ve süreler:

| Faz | Ne yapacaksınız? | Süre | Başarı ölçütü |
|---|---|---|---|
| 0 | GitHub, Supabase, Vercel hesapları; zip'i açma; Git kurulumu | 10 dk | Üç hesaba giriş yapabiliyorsunuz |
| 1 | Supabase projesi → e-posta doğrulamasını kapat → `01`, `02` SQL → 4 kullanıcı → `03` SQL → anahtarları kopyala | 25 dk | `profiles` 4 aktif satır; `transfers` 5 satır |
| 2 | (İsteğe bağlı) yerelde `npm run dev` | 10 dk | Giriş ekranı açılır |
| 3 | GitHub'a `git push` | 10 dk | ~17 commit görünür; `.env` yok |
| 4 | Vercel'e bağla (Root Directory = `app`), iki ortam değişkeni | 10 dk | Canlı adres açılır |
| 5 | 22 senaryoyu canlıda dene; ikinci cihaz; uçak modu | 30–45 dk | Tablodaki beklenen sonuçlar |
| 6 | Raporu tamamla: ekip bilgileri, URL'ler, ekran görüntüleri, AI log onayı, EDS biçimi | 30 dk | Rapor eksiksiz |
| 7 | `Savunma_Rehberi` ile prova; her üye bir bölümü anlatsın | 60 dk | 15 soruyu cevaplayabilme |

**Önce/sonra kuralı:** Faz 1'deki *Confirm email* kapatılmadan Faz 5'te yönetici ekranından açılan hesaplar giriş yapamaz. Root Directory `app` olmadan Vercel derlemesi başarısız olur.

# 7. Dürüstlük notları

- **Hesap oluşturma tasarımı:** Yönetici ekranı hesabı `signUp` ile oluşturur; bu sayede gizli anahtar hiç kullanılmaz. Bedeli, projede kayıtların açık olması ve e-posta doğrulamasının kapalı olmasıdır. Güvenlik önlemi: yeni hesap **pasif** doğar, yönetici etkinleştirene kadar hiçbir veriye/işleme erişemez (test edildi). Daha sıkı alternatif, sunucu tarafında gizli anahtarlı bir API yoludur (sonraki geliştirme).
- **Demo HTML dosyası gerçek sistem değildir;** aynı kuralların tarayıcıda simülasyonudur.
- **Performans ölçümü yereldir;** ağ gecikmesi içermez.
- Savunmada her kararın gerekçesini sizin anlatabilmeniz gerekir; ödev bunu ölçer.


## Güncelleme (son durum)

- **Tamamlandı:** 5 aşamalı transfer, 8 aşamalı satın alma ve sipariş, Satın Alma Personeli rolü, tedarikçi/teklif/mal kabul, genişletilmiş kullanıcı yönetimi, demo HTML (tek giriş formu: kullanıcı adı + şifre; rol hesaptan gelir).
- **Testler:** veritabanı 31/31, iş akışı 23/23, seed 21/21, kalıcılık 1/1, HTTP uçtan uca 18/18, demo 53/53; `tsc` temiz, `next build` 16 sayfa.
- **Yapılmadı (ekip):** gerçek Supabase Auth girişi, gerçek tarayıcı/telefon testi, GitHub'a gönderme, Vercel yayını. Kapsam dışı: Realtime, çevrimdışı mod, kamera ile barkod.
- **Sıradaki adımlar:** Git kurulumu → Supabase (5 kullanıcı, SQL 01→02→03) → GitHub (herkese açık depo) → Vercel (Root Directory = `app`, 2 ortam değişkeni) → canlı test → rapordaki köşeli alanları doldurma. Ayrıntı: `docs/DEPLOY.md`.
