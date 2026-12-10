# SwiftStock – Yayınlama ve Doğrulama Kılavuzu (adım adım)

> Bu adımlar ekibin kendi hesaplarıyla yapılır. Her adımın sonunda bir **Kontrol** satırı vardır; sonucu görmeden bir sonraki adıma geçmeyin.
>
> **Tahmini süre:** ilk kez yapanlar için 60–90 dakika.

## Faz 0 — Hazırlık (10 dk)
1. Üç hesap açın (ücretsiz): **GitHub** (github.com), **Supabase** (supabase.com), **Vercel** (vercel.com; "Continue with GitHub" ile bağlayın).
2. `mobil-depo-stok.zip` dosyasını bir klasöre çıkarın. İçinde `.git` klasörü (commit geçmişi) vardır; silmeyin.
3. Bilgisayarınızda **Git** kurulu olmalı (git-scm.com). Kontrol: terminalde `git --version`.
4. `Demo_Hesaplari.txt` dosyasını (zip dışında verildi) açık tutun.

## Faz 1 — Supabase: veritabanı ve kimlik (25 dk)
**1-1. Proje oluşturun:** Supabase → *New project* → ad: `swiftstock`, bölge: size yakın (ör. Frankfurt), güçlü bir *Database password* belirleyip güvenli yere kaydedin (depoya yazmayın). Kontrol: panel açılır, proje "Healthy".

**1-2. Kimlik doğrulama ayarları** (*Authentication → Sign In / Providers → Email*):
- *Enable Email provider* **açık**.
- **Confirm email (e-posta doğrulaması) KAPALI.** (Yönetici ekranından açılan hesapların hemen giriş yapabilmesi için.)
- *Allow new users to sign up* **AÇIK kalmalı.** Neden? Yönetici ekranı hesabı bu özellikle oluşturur. Güvenlik: yeni hesap **pasif doğar** ve yönetici etkinleştirene kadar hiçbir veri göremez/işlem yapamaz (TC-27 ile test edildi). Bunun artısı gizli anahtar gerektirmemesidir; eksisi dışarıdan pasif hesap kaydı denenebilmesidir.
Kontrol: ayarlar kaydedildi.

**1-3. SQL dosyalarını çalıştırın** (*SQL Editor → New query*). Her dosyanın içeriğini kopyalayıp yapıştırın ve **Run** deyin; **sırayı bozmayın**:
1. `db/01_schema.sql` → tablolar, kurallar, güvenlik (RLS), fonksiyonlar, görünümler
2. `db/02_seed.sql` → 2 depo, 11 raf, 20 ürün, açılış stokları
3. Sonradan eklenen değişiklikler (sırayla): `db/04_ekstra_urun_su.sql`, `db/05_barkod_duzelt.sql`, `db/06_madde4_teslim_rafi.sql`, `db/07_madde6_cikis_nedeni.sql`, `db/08_madde15_2fa.sql`. Not: 03 numaralı demo kullanıcı betiği 1-5 adımında çalışır; 04-08, 01-03'ten sonra çalıştırılır. 2FA için *Authentication → Multi-Factor* altında TOTP açık olmalıdır.
> `db/00_local_supabase_shim.sql` ve `reset_local.sh` **yalnız yerel testtir; çalıştırmayın.**
Kontrol: `select count(*) from products;` → 20.

**1-4. Dört demo hesabı oluşturun** (*Authentication → Users → Add user → Create new user*; **Auto Confirm User** kutusunu işaretleyin). E-posta ve şifreleri `Demo_Hesaplari.txt` dosyasından alın:
`ahmet.yilmaz@swiftstock.test`, `elif.demir@swiftstock.test`, `mehmet.kaya@swiftstock.test`, `can.aksoy@swiftstock.test`, `ayse.celik@swiftstock.test`.
Kontrol: Users listesinde 5 satır.

**1-5. Rolleri ve demo hareketlerini yükleyin:** SQL Editor'de `db/03_demo_users.sql` dosyasını çalıştırın. Bu betik hesapları etkinleştirir, rol/depo yetkisi verir ve **gerçek iş kuralı fonksiyonlarıyla** demo hareketleri üretir.
Kontrol: `select full_name, role, is_active from profiles;` → 5 satır, hepsi aktif; `select count(*) from stock_transactions;` → 10'dan fazla; `select count(*) from transfers;` → 5.
> Hata "Önce Authentication > Users…" derse 1-5 eksiktir.

**1-6. API anahtarlarını alın** (*Project Settings → API Keys*):
- **Project URL**
- **Publishable key** (`sb_publishable_…`; eski projelerde `anon` anahtarı)
> **Secret / service_role anahtarını kopyalamayın, hiçbir yere yazmayın.** Bu proje onu kullanmaz.

## Faz 2 — (İsteğe bağlı) Yerel deneme (10 dk)
Node.js 20+ kurulu olmalı. Terminalde:
```bash
cd mobil-depo-stok/app
cp .env.example .env.local      # dosyayı açıp URL ve PUBLISHABLE anahtarı yazın
npm install
npm run dev                      # tarayıcıda http://localhost:3000
```
Kontrol: giriş ekranı gelir; `ahmet.yilmaz` + şifre ile giriş yapılır.

## Faz 3 — GitHub (10 dk)
1. github.com → *New repository* → ad `swiftstock` (veya `mobil-depo-stok`) → **boş** oluşturun (README eklemeyin).
2. Terminalde (zip'i çıkardığınız klasörde):
```bash
git config user.name  "Adınız Soyadınız"
git config user.email "e-postanız"
git remote add origin https://github.com/KULLANICI/swiftstock.git
git branch -M main
git push -u origin main
```
3. Kontrol: GitHub'da dosyalar ve ~17 commit görünür. `git ls-files | grep -i env` → yalnızca `app/.env.example`. **`Demo_Hesaplari.txt` depoya girmemelidir.**
4. Öğretim elemanına erişim: *Settings → Collaborators* (özel depo ise).
5. Her ekip üyesi kendi katkısını gösteren commit'ler atmalıdır (ör. README'ye canlı bağlantı).

## Faz 4 — Vercel ile yayın (10 dk)
1. Vercel → *Add New → Project* → GitHub deponuzu seçin → *Import*.
2. **Root Directory = `app`** (çok önemli; Next.js uygulaması alt klasördedir).
3. *Environment Variables*: `NEXT_PUBLIC_SUPABASE_URL` = Project URL; `NEXT_PUBLIC_SUPABASE_ANON_KEY` = Publishable key. (Başka hiçbir anahtar eklemeyin.)
4. *Deploy*. Bitince canlı adresi (`https://….vercel.app`) kopyalayın.
5. (İsteğe bağlı) Supabase → *Authentication → URL Configuration → Site URL* alanına canlı adresi yazın.
Kontrol: canlı adres açılır, giriş ekranı gelir. Ortam değişkenini sonradan değiştirirseniz **Redeploy** gerekir.

## Faz 5 — Canlı doğrulama (30–45 dk)
Tarayıcıda canlı adrese gidin; ikinci cihazda (telefon) aynısını yapın. Sonuçları rapordaki tabloya (Bölüm 9.6) ve test matrisine yazın.

| # | Senaryo | Nasıl denenir? | Beklenen |
|---|---|---|---|
| 1–4 | Dört rolle giriş | `ahmet.yilmaz`, `mehmet.kaya`, `can.aksoy`, `ayse.celik` + şifreler | Her biri kendi paneline girer; menüler role göre farklı (önce rol seçilir, sonra kullanıcı adı + şifre; seçilen rolle hesap rolü uyuşmazsa giriş reddedilir) |
| 4 | Yetkili depo | Ahmet ile Stok Girişi → depo listesinde yalnız **Ana Depo** | Bakım-Onarım Ara Deposu seçilemez |
| 5 | Ürün arama | Stok Sorgula → "rulman", "RLM-6204", olmayan "XYZ99" | 2 sonuç, 1 sonuç, "ürün bulunamadı" uyarısı |
| 6–7 | Giriş / çıkış | Ahmet: Ana Depo, A-01-02, Rulman 6204 → **10 adet çıkış** | Stok **60 → 50**; yeni stok gösterilir; geçmişte "Ahmet Yılmaz" |
| 8 | Yetersiz stok | Aynı rafta 9999 çıkış | Hata, stok değişmez |
| 9 | Geçersiz miktar | 0, -5, boş | Reddedilir |
| 10 | Çift gönderim | Telefonda uçak modu → Kaydet → "belirsiz" uyarısı → bağlantıyı açıp **aynı ekrandan** tekrar gönder | Stok yalnız bir kez değişir |
| 11–12 | Transfer (5 aşama) | Elif: yeni talep (Ana→Bakım-Onarım) → Mehmet **onayla** → Ahmet **hazırla**, **sevkiyata çıkar** (kaynak düşer, transit stok) → Elif **teslim al** | Her aşamada stepper ilerler; stok yalnız sevkiyat ve teslimde değişir |
| 13 | İptal | Mehmet: yoldaki transferi gerekçeyle iptal | Kaynak rafa iade |
| 14–15 | Sayım | Ahmet'te Sayım menüsü yok; Mehmet: sayım + gerekçesiz deneme + gerekçeli düzeltme | Gerekçesiz reddedilir |
| 16 | Yönetici işlem | Ayşe: menüde giriş/çıkış/sayım yok | Yalnız izleme |
| 17 | Gizlilik | Ahmet ve Elif geçmişleri | Her biri yalnız kendi işlemlerini görür |
| 18–19 | Uyarılar | Mehmet/Ayşe panel + Uyarılar | 3 kritik ürün; 24 saati aşan transfer (YAG-HID46 20 lt) |
| 20 | Kalıcılık | Çıkış yapıp tekrar giriş / sayfayı yenile | Veriler aynı |
| 21 | Mobil | Telefonda temel işlemler + menü + Geri tuşu | Sorunsuz |
| 22 | Yetkisiz erişim | Tarayıcı konsolundan (F12) rol/stok güncelleme isteği | Reddedilir |

| 23 | Satın alma (8 aşama) | Ahmet: yeni talep → Mehmet **onayla** → Can: 2 teklif ekle, birini seç, sipariş oluştur, **siparişi ver**, teslimat bekleniyor → Ahmet: **mal kabul** (hasarlı gir) → Mehmet **onayla** | Stok yalnız mal kabulde artar (teslim − hasarlı); SA kaydı tamamlandı |
| 24 | Rol kısıtı | Ahmet teklif/tedarikçi ekrana giremez; Can talebi onaylayamaz, mal kabul yapamaz | Reddedilir |

Kullanıcı yönetimi: Ayşe → Kullanıcı Yönetimi → yeni hesap (rol ve departman oluştururken seçilir; Auth hesabı otomatik açılır) → depo yetkisi ata → aktif yap → o hesapla giriş dene.

## Faz 6 — Raporu tamamlayın (30 dk)
1. `docs/Proje_Raporu.docx`: kapaktaki **ekip bilgileri, canlı URL, GitHub bağlantısı, şifreler** alanlarını doldurun.
2. Bölüm 6'ya canlıdan alınmış **ekran görüntülerini** ekleyin (en az: giriş, panel, işlem formu, hata ekranı, transferler).
3. Bölüm 9.6 tablosunu ve test matrisindeki "Kısmen/Yapılmadı" satırlarını canlı sonuçlarınızla güncelleyin.
4. AI Development Log: kendi etkileşimlerinizi ekleyin, "Ekip onayı" sütununu doldurun.
5. Raporu EDS'deki örnek rapor biçimine uyarlayın.

## Sorun giderme
| Belirti | Neden / çözüm |
|---|---|
| "Yapılandırma eksik" | Vercel ortam değişkenleri yok/yanlış → ekleyin, **Redeploy** |
| Giriş: "Kullanıcı adı veya şifre hatalı" | Kullanıcı 1-4'te "Auto Confirm" olmadan oluşturulmuş olabilir veya şifre yanlış |
| "Hesabınız pasif…" | `03_demo_users.sql` çalışmadı veya e-posta uyuşmuyor |
| Personelde depo/raf listesi boş | `user_warehouses` ataması yok → 1-5'i tekrar çalıştırın |
| Yönetici hesap oluşturunca giriş yapılamıyor | Confirm email açık kalmış → 1-2 |
| Vercel derleme hatası "no Next.js" | Root Directory `app` değil |
| 401/403 hataları | `01_schema.sql` tam çalışmamış → SQL Editor çıktısındaki hatayı okuyun; gerekirse projeyi silip 1-1'den başlayın |
