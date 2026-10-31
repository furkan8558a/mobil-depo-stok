# Mobil Depo ve Stok Takip Sistemi

CENG 409 – Sistem Analizi ve Tasarımı · 2026-2027 Dönem Projesi · **Geliştirme yolu: Alternatif 1 (Next.js + Supabase + Vercel)**

| | |
|---|---|
| **Canlı sistem** | `[Vercel dağıtımından sonra yazılacak]` |
| **Test hesabı – Depo Sorumlusu** | `sorumlu@demo.test` · şifre: `[ekip belirler]` |
| **Test hesabı – Depo Personeli** | `personel@demo.test` · şifre: `[ekip belirler]` (yetkili depo: ANA) |
| **Rapor** | [`docs/Proje_Raporu.docx`](docs/Proje_Raporu.docx) · **Arayüz demosu (tarayıcıda çift tıkla):** [`docs/Depo_Stok_Demo.html`](docs/Depo_Stok_Demo.html) |

> Köşeli parantezli alanlar yayınlama sonrası doldurulur ([`docs/DEPLOY.md`](docs/DEPLOY.md)). Gerçek işletme verisi yoktur; tüm veri sentetiktir.

## Ne yapar?
Depo personeli telefondan **stok girişi, çıkışı ve iki aşamalı transfer** yapar; depo sorumlusu **sayım farkını gerekçeyle düzeltir, transferi iptal eder, ürün kartı açar, kritik stok ve geciken transferleri izler**. Her stok değişikliği değiştirilemez bir hareket kaydı üretir (kim, ne zaman, ne kadar, sonraki bakiye).

## Teknoloji
Next.js 14 (App Router) · React 18 · TypeScript 5 · `@supabase/supabase-js` 2 · Supabase (Auth + PostgreSQL + PostgREST) · GitHub · Vercel.

## Mimari ve güvenlik (özet)
- İş kuralları arayüzde değil, **veritabanı fonksiyonlarındadır** (`rpc_stock_in`, `rpc_stock_out`, `rpc_transfer_start/receive/cancel`, `rpc_count_adjust`). Arayüz atlansa bile kurallar uygulanır.
- İstemci stok/hareket/transfer/sayım tablolarına **doğrudan yazamaz** (RLS: yazma politikası yok; GRANT geri alınmış).
- Stok satırı `SELECT … FOR UPDATE` ile kilitlenir; `CHECK (quantity >= 0)` son savunma hattıdır.
- Aynı işlem anahtarıyla gelen istek yalnız bir kez uygulanır (çift tıklama / bağlantı kopması güvenli).
- İstemcide **yalnızca yayınlanabilir (publishable/anon) anahtar** kullanılır. Gizli (secret) ve `service_role` anahtarı bu projede **hiç kullanılmaz** ve depoya konmaz.
- Yeni hesaplar **pasif** doğar; rol ve depo ataması sorumlu/yönetici tarafından yapılır.

## Klasör yapısı
```
db/        01_schema.sql  02_seed.sql  03_demo_users.sql  (Supabase'de bu sırayla çalıştırılır)
           00_local_supabase_shim.sql, reset_local.sh  (yalnız yerel test için)
app/       Next.js uygulaması (app/, components/, lib/)  ·  app/tests: HTTP uçtan uca test
tests/     run_db_tests.py (31 test) · results.json / results.md · bench_results.json (yerel performans)
docs/      Proje_Raporu.docx · DEPLOY.md · Savunma_Rehberi · diagrams/ · tools/ (diyagram betikleri)
```

## Yerel çalıştırma
```bash
cd app
cp .env.example .env.local      # Supabase URL ve PUBLISHABLE anahtarını yazın (secret anahtar YAZMAYIN)
npm install
npm run dev                     # http://localhost:3000
```
Supabase kurulumu için: [`docs/DEPLOY.md`](docs/DEPLOY.md).

## Testler
Yerel testler PostgreSQL 16 (+ PostgREST 16.5) gerektirir.
```bash
./db/reset_local.sh && python3 tests/run_db_tests.py      # veritabanı: 31 test (iş kuralı, güvenlik, eşzamanlılık)
./app/tests/run_e2e.sh                                    # HTTP katmanı: 14 test (PostgREST + supabase-js + uygulama kodu)
cd app && npx tsc --noEmit && npm run build               # tip denetimi + üretim derlemesi
```
Son çalıştırma: veritabanı **31/31** (5 ardışık çalıştırmada), HTTP **14/14**, `tsc` ve `next build` (11 sayfa) başarılı. Performans (yerel, ağsız): stok girişi p50 1,8 ms / p95 2,4 ms (`./app/tests/run_bench.sh`). Beklenen/gerçekleşen tablosu: `docs/Proje_Raporu.docx` Ek A.

> Betiklerdeki yerel parola/JWT sırrı (`localtest`, `local-test-secret…`) yalnızca test ortamı sabitleridir; gerçek bir sistemle ilgisizdir.

## Bilinen sınırlılıklar
Çevrimdışı mod yok · kamera ile barkod okutma yok · rol değişikliği ve depo/raf yönetimi uygulamada yok (rol bilerek yalnız veritabanında) · performans yalnız yerelde ölçüldü · gerçek tarayıcı/cihaz testi ve canlı yayın ekip tarafından yapılacaktır. Ayrıntı: rapor Bölüm 9.5 ve 11.2.
