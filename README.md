# SwiftStock – Mobil Depo ve Stok Takip Sistemi

CENG 409 – Sistem Analizi ve Tasarımı · Pamukkale Üniversitesi · Endüstri Mühendisliği · 2026-2027 Dönem Projesi
**Geliştirme yolu:** Next.js + Supabase + Vercel

| | |
|---|---|
| **Canlı sistem** | `[Vercel dağıtımından sonra yazılacak]` |
| **Depo Personeli 1** | `ahmet.yilmaz` (Ana Depo) · şifre: `[ekip belirler]` |
| **Depo Personeli 2** | `elif.demir` (Bakım-Onarım Ara Deposu) · şifre: `[ekip belirler]` |
| **Depo Sorumlusu** | `mehmet.kaya` · şifre: `[ekip belirler]` |
| **Satın Alma Personeli** | `can.aksoy` · şifre: `[ekip belirler]` |
| **Satın Alma Personeli** | Tedarikçi yönetimi, teklif toplama ve seçme, sipariş oluşturma/güncelleme/verme, tüm stoğu salt okunur görme | Stok hareketi, talep onayı, mal kabul |
| **Yönetici** | `ayse.celik` · şifre: `[ekip belirler]` |
| **Rapor** | [`docs/Proje_Raporu.docx`](docs/Proje_Raporu.docx) |
| **Arayüz demosu** (çift tıkla aç, sunucu gerekmez) | [`docs/Depo_Stok_Demo.html`](docs/Depo_Stok_Demo.html) |
| **Kurulum ve canlı doğrulama rehberi** | [`docs/DEPLOY.md`](docs/DEPLOY.md) |

> Köşeli parantezli alanlar yayınlama sonrası doldurulur. Şifreler kaynak kodda ve veritabanında **yoktur**; hesaplar Supabase Auth'ta oluşturulur. Veriler sentetiktir.

## Roller
| Rol | Yapabilir | Yapamaz |
|---|---|---|
| **Depo Personeli** (2 kişi) | Yetkili depoda stok girişi/çıkışı, transfer ve satın alma talebi, transferi hazırlama/sevk/teslim alma, mal kabul, kendi deposuna gelen transferi teslim alma, ürün/stok sorgulama, **yalnız kendi** hareket geçmişi | Sayım düzeltme, başkasının hareketini görme, yetkisiz depo, kullanıcı/ürün yönetimi |
| **Depo Sorumlusu** | Transfer/satın alma talebi ve mal kabul onayı, tüm depoları ve tüm hareketleri (kullanıcı adlarıyla) görme, sayım ve gerekçeli düzeltme, transferi gerekçeyle iptal, kritik stok ve 24 saati aşan transfer takibi | Stok girişi/çıkışı/transfer |
| **Satın Alma Personeli** | Tedarikçi yönetimi, teklif toplama ve seçme, sipariş oluşturma/güncelleme/verme, tüm stoğu salt okunur görme | Stok hareketi, talep onayı, mal kabul |
| **Yönetici** | Hesap oluşturma/pasife alma, rol ve depo yetkisi atama, tüm stok/hareket/rapor/uyarıları izleme | Stok girişi, çıkışı, transfer, sayım (yalnız izler) |

Yetkiler arayüzde gizlenmekle kalmaz; **veritabanında (RLS, GRANT, fonksiyon içi rol kontrolü) zorunlu kılınır**. Yetkisiz bir REST isteği de reddedilir.

## Modüller
Giriş · Panel (role özel KPI ve grafikler) · Ürün ve stok sorgulama · Stok girişi · Stok çıkışı · Depolar arası transfer (5 aşama: talep → onay → hazırlık → sevkiyat → teslim; transit stok) · Satın alma ve siparişler (8 aşama, teklif karşılaştırma, mal kabul) · Tedarikçiler · Sayım ve düzeltme · Hareket geçmişi (tarih/kullanıcı/ürün/depo/tür filtreleri) · Uyarılar ve bildirim zili · Yönetici raporları · Kullanıcı yönetimi. Her sayfada **Geri** tuşu, sol menü (mobilde açılır).

## Teknoloji
Next.js 14 (App Router) · React 18 · TypeScript 5 · `@supabase/supabase-js` 2 · Supabase (Auth + PostgreSQL + PostgREST) · Vercel · GitHub.

## Mimari ve güvenlik (özet)
- İş kuralları arayüzde değil **veritabanı fonksiyonlarındadır** (`rpc_stock_in/out`, `rpc_transfer_start/receive/cancel`, `rpc_count_adjust`, `rpc_user_set_access`). Arayüz atlansa bile kurallar uygulanır.
- İstemci hiçbir tabloya doğrudan yazamaz (ürün/depo tanımları dahil; bunlar veritabanından yönetilir).
- Stok satırı kilitlenir (`FOR UPDATE`); `CHECK (quantity >= 0)` son savunma hattıdır; hareket kayıtları değiştirilemez (tetikleyici).
- Aynı işlem anahtarı yalnız bir kez uygulanır; aynı anahtar farklı içerikle reddedilir.
- İstemcide **yalnızca yayınlanabilir (publishable/anon) anahtar** vardır; gizli/`service_role` anahtarı kullanılmaz. Hesap oluşturma `signUp` ile yapılır ve hesap **pasif** doğar; rol/depo yetkisini yalnız yönetici verir.
- Uyarılar ayrı tablo yerine gerçek kayıtlardan üretilen görünümdür (`v_alerts`).

## Klasör yapısı
```
db/        01_schema.sql  02_seed.sql  03_demo_users.sql   (Supabase'de bu sırayla)
           00_local_supabase_shim.sql, reset_local.sh       (yalnız yerel test)
app/       Next.js uygulaması (app/, components/, lib/)  ·  app/tests: HTTP uçtan uca ve performans testleri
tests/     run_db_tests.py · run_seed_tests.py · run_persistence_test.py · demo_jsdom_test.js · build_test_matrix.py · *_results.json
docs/      Proje_Raporu.docx · Savunma_Rehberi.docx · Durum_ve_Yol_Haritasi.docx · DEPLOY.md · Depo_Stok_Demo.html · diagrams/ · tools/
```

## Yerel çalıştırma
```bash
cd app && cp .env.example .env.local     # Supabase URL ve PUBLISHABLE anahtarı yazın (secret anahtar YAZMAYIN)
npm install && npm run dev               # http://localhost:3000
```
Supabase ve canlıya alma: [`docs/DEPLOY.md`](docs/DEPLOY.md).

## Testler
Yerel testler Linux + PostgreSQL 16 (+ PostgREST 16.5) gerektirir.
```bash
./db/reset_local.sh && python3 tests/run_db_tests.py   # 31 test: iş kuralı, güvenlik, eşzamanlılık
python3 tests/run_seed_tests.py                        # 17 test: seed, demo etkinlik, üç rol
./app/tests/run_e2e.sh                                 # 17 test: HTTP (PostgREST + supabase-js + uygulama kodu)
python3 tests/run_persistence_test.py                  # 1 test: sunucu yeniden başlatma sonrası veri
NODE_PATH=... node tests/demo_jsdom_test.js            # 50 kontrol: HTML demo (npm i jsdom)
./app/tests/run_bench.sh                               # yerel performans (ağ gecikmesi yok)
python3 tests/build_test_matrix.py                     # 22 senaryolu eşleme matrisi
cd app && npx tsc --noEmit && npm run build            # tip denetimi + üretim derlemesi
```
Son durum: DB **31/31**, seed/rol **17/17**, HTTP **17/17**, kalıcılık **1/1**, demo **50/50**, `tsc` ve `next build` başarılı. İstemdeki 22 senaryodan **17'si otomatik başarılı, 4'ü kısmen, 1'i yapılmadı** (rapor Bölüm 9.7).

## Bilinen sınırlılıklar
Gerçek Supabase Auth girişi, bulut dağıtımı, gerçek tarayıcı/mobil cihaz testi yapılmadı (ekip yapacak; `docs/DEPLOY.md` Faz 5) · çevrimdışı mod yok · kamerayla barkod okuma yazıldı ama gerçek telefonda denenmedi (el okuyucu/elle giriş HTTP testle doğrulandı) · ürün/depo yönetim ekranı yok (veritabanından) · performans yalnız yerelde ölçüldü. Ayrıntı: rapor Bölüm 9.5 ve 11.2.
