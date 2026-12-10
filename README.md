# SwiftStock – Mobil Depo ve Stok Takip Sistemi

CENG 409 Sistem Analizi ve Tasarımı dersi dönem projesi. Pamukkale Üniversitesi, Endüstri Mühendisliği, 2026-2027.

Uygulama, bir işletmenin iki deposundaki stok giriş/çıkışlarını, depolar arası transferleri, satın alma taleplerini ve sayım düzeltmelerini telefondan takip etmek için hazırlandı. Geliştirme yolu: Next.js + Supabase + Vercel.

| | |
|---|---|
| Canlı sistem | https://app-flax-one-76.vercel.app |
| Kaynak kod | https://github.com/furkan8558a/mobil-depo-stok |
| Rapor | [`docs/Proje_Raporu.docx`](docs/Proje_Raporu.docx) |
| Arayüz demosu (sunucusuz, çift tıklayıp açılır) | [`docs/Depo_Stok_Demo.html`](docs/Depo_Stok_Demo.html) |
| Kurulum rehberi | [`docs/DEPLOY.md`](docs/DEPLOY.md) |

## Demo hesapları
Girişte önce rol seçilir, sonra kullanıcı adı ve şifre yazılır. Şifreler rapor ekinde ve sunumda verilir; bu depoda yer almaz.

| Rol | Kullanıcı adı |
|---|---|
| Depo Personeli (Ana Depo) | `ahmet.yilmaz` |
| Depo Personeli (Bakım-Onarım Ara Deposu) | `elif.demir` |
| Depo Sorumlusu | `mehmet.kaya` |
| Satın Alma Personeli | `can.aksoy` |
| Yönetici | `ayse.celik` |

Veriler örnek (sentetik) veridir. Giriş yaptıktan sonra sol menüdeki **Hesabım** sayfasından şifre değiştirilebilir ve isteğe bağlı iki aşamalı doğrulama (2FA) açılabilir.

## Roller
| Rol | Yapabilir | Yapamaz |
|---|---|---|
| Depo Personeli | Yetkili depolarda stok girişi ve çıkışı, transfer ve satın alma talebi, transferi hazırlama, sevk etme, teslim alma (raf seçerek), mal kabul, stok sorgulama, kendi hareket geçmişi | Sayım düzeltme, başkasının hareketini görme, yetkisiz depo, kullanıcı yönetimi |
| Depo Sorumlusu | Transfer ve satın alma onayı, tüm depolar ve tüm hareketler, sayım ve gerekçeli düzeltme, transfer iptali, kritik stok takibi | Stok girişi, çıkışı, transfer |
| Satın Alma Personeli | Tedarikçi yönetimi, teklif toplama ve seçme, sipariş oluşturma ve verme, tüm stoğu salt okunur görme | Stok hareketi, talep onayı, mal kabul |
| Yönetici | Hesap oluşturma ve pasife alma, rol ve depo yetkisi atama, tüm stok, hareket, rapor ve uyarıları izleme | Stok girişi, çıkışı, transfer, sayım |

Yetkiler yalnızca arayüzde gizlenmez; veritabanında (RLS, GRANT ve fonksiyon içindeki rol kontrolü) uygulanır. Yetkisiz bir REST isteği de reddedilir.

## Modüller
Giriş, panel, ürün ve stok sorgulama, stok girişi, stok çıkışı (neden seçmek zorunlu), depolar arası transfer (talep, onay, hazırlık, sevkiyat, teslim), satın alma ve siparişler (8 aşama), tedarikçiler, sayım ve düzeltme, hareket geçmişi, uyarılar, yönetici raporları, kullanıcı yönetimi ve hesabım.

Ürün seçerken barkod okutulabilir (el okuyucu veya telefon kamerası), kod yazılabilir ya da "Listeden seç" ile fareyle seçilebilir. Zorunlu alanlar kırmızı noktayla işaretlidir.

## Teknoloji
Next.js 14 (App Router), React 18, TypeScript, supabase-js, Supabase (Auth, PostgreSQL, PostgREST), Vercel, GitHub.

## Mimari ve güvenlik
- İş kuralları arayüzde değil, veritabanı fonksiyonlarındadır (`rpc_stock_in`, `rpc_stock_out`, `rpc_transfer_*`, `rpc_count_adjust` gibi). Arayüz atlansa bile kurallar çalışır.
- İstemci tablolara doğrudan yazamaz. Stok satırı işlem sırasında kilitlenir ve `CHECK (quantity >= 0)` ile negatif stok engellenir.
- Stok hareket kayıtları silinemez ve değiştirilemez (tetikleyici ile korunur).
- Aynı işlem anahtarı yalnızca bir kez uygulanır; çift tıklama stoğu iki kez değiştirmez.
- İstemcide yalnızca yayınlanabilir (anon/publishable) anahtar bulunur; `service_role` anahtarı hiçbir yerde kullanılmaz. Yeni kayıt olan hesap pasif doğar, rolü ve deposunu yalnızca yönetici verir.
- İki aşamalı doğrulama açık olan hesap, kodu girmeden hiçbir veriye erişemez (kontrol veritabanında yapılır).

## Klasör yapısı
```
db/     01_schema.sql, 02_seed.sql, 03_demo_users.sql   Supabase'de bu sırayla çalıştırılır
        04 - 08                                          sonradan eklenen değişiklikler (ek ürün, barkod düzeltmesi, teslim rafı, çıkış nedeni, 2FA)
        00_local_supabase_shim.sql, reset_local.sh       yalnızca yerel test için
app/    Next.js uygulaması (app, components, lib) ve app/tests (HTTP uçtan uca testler)
tests/  veritabanı, iş akışı, seed ve demo testleri
docs/   rapor, DEPLOY.md, demo HTML, diyagramlar
```

## Yerel çalıştırma
```bash
cd app
cp .env.example .env.local     # Supabase URL ve publishable anahtarı yazın (secret anahtar yazmayın)
npm install
npm run dev                    # http://localhost:3000
```
Supabase ve Vercel kurulumu için [`docs/DEPLOY.md`](docs/DEPLOY.md) dosyasına bakın.

## Testler
Yerel testler Linux, PostgreSQL 16 ve PostgREST gerektirir.
```bash
python3 tests/run_db_tests.py          # 33 test: iş kuralları, güvenlik, eşzamanlılık
python3 tests/run_workflow_tests.py    # 23 test: transfer ve satın alma akışları
python3 tests/run_seed_tests.py        # 21 test: örnek veri ve roller
./app/tests/run_e2e.sh                 # 21 test: HTTP uçtan uca (PostgREST + supabase-js)
node tests/demo_jsdom_test.js          # 74 kontrol: HTML demo (jsdom gerekir)
cd app && npx tsc --noEmit && npm run build
```
Hepsi geçiyor.

## Bilinen sınırlılıklar
- Kamerayla barkod okuma gerçek telefonda denenmedi; el okuyucu ve elle giriş testlerle doğrulandı.
- Çevrimdışı çalışma yok.
- Ürün ve depo tanımları için yönetim ekranı yok; bunlar veritabanından yapılır.
- Performans yalnızca yerel ortamda ölçüldü.
- Demo şifreleri sunum kolaylığı için basit tutuldu. Gerçek kullanımda güçlü şifre ve 2FA zorunlu yapılmalıdır.
