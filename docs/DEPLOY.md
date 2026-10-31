# Yayınlama Kılavuzu (Supabase → GitHub → Vercel)

> Bu adımlar **sizin hesaplarınızla** yapılır; hazır kod ve SQL dosyaları depodadır. Panel menü adları zamanla değişebilir; farklı görürseniz aynı işi yapan menüyü arayın. Ücretsiz plan kotalarını ve kurallarını (ör. uzun süre kullanılmayan projenin duraklatılması) Supabase/Vercel panelinden **teslimden önce** kontrol edin.

## A. Supabase (veritabanı + kimlik)
1. supabase.com → **New project**. Güçlü bir veritabanı parolası belirleyin ve güvenli yerde saklayın (depoya yazmayın).
2. **Authentication** bölümünde e-posta/şifre girişinin açık olduğunu doğrulayın. **Yeni kullanıcı kaydını (sign-ups) kapatın**; hesapları siz açacaksınız. (Kayıt açık kalsa bile yeni hesap pasif doğar, ama kapatmak daha güvenlidir.)
3. **SQL Editor** → New query. Sırayla yapıştırıp **Run** edin:
   1. `db/01_schema.sql` (tablolar, kurallar, güvenlik)
   2. `db/02_seed.sql` (sentetik depo/ürün/stok)
   > `db/00_local_supabase_shim.sql` dosyasını **çalıştırmayın** (yalnız yerel test içindir).
4. **Authentication → Users → Add user** ile iki hesap oluşturun (e-postayı **otomatik onaylı** işaretleyin):
   `sorumlu@demo.test` ve `personel@demo.test` (şifreleri siz belirleyin; kolay tahmin edilemez olsun).
5. **SQL Editor**’de `db/03_demo_users.sql` dosyasını çalıştırın (ilk sorumlu hesabını etkinleştirir ve rolünü verir; personeli Ana Depo’ya atar). Kendi e-posta adreslerinizi kullandıysanız dosyada değiştirin. **Sonraki hesapları** uygulamadaki *Kullanıcı yetkileri* ekranından (sorumlu girişiyle) etkinleştirip depo atayabilirsiniz; rol değişikliği yalnız SQL ile yapılır.
6. Kontrol sorgusu: `select p.full_name, p.role, p.is_active from profiles p;` → iki satır, ikisi `is_active = true`.
7. **Project Settings → API Keys** bölümünden iki değeri alın:
   - **Project URL**
   - **Publishable key** (`sb_publishable_…`; eski projelerde `anon` anahtarı)
   > **Secret / service_role anahtarını kopyalamayın, hiçbir yere yazmayın.** Bu proje onu kullanmaz.

## B. GitHub
```bash
cd mobil-depo-stok            # bu klasör zaten bir git deposu (yerel commit geçmişiyle)
git remote add origin https://github.com/<kullanici>/mobil-depo-stok.git
git push -u origin main
```
- Göndermeden önce: `git status` ve `git log --oneline` ile commit geçmişini, `git ls-files | grep -i env` ile `.env` dosyalarının **izlenmediğini** kontrol edin (yalnızca `.env.example` görünmeli).
- Öğretim elemanına depo erişimi verin (private ise collaborator ekleyin).
- Geliştirmeye kendi commit’lerinizle devam edin (ör. kendi düzeltmeleriniz, README’deki canlı linkin eklenmesi).

## C. Vercel
1. vercel.com → **Add New → Project** → GitHub deposunu içe aktarın.
2. **Root Directory** = `app` (önemli: Next.js uygulaması alt klasördedir). Framework otomatik **Next.js** seçilir.
3. **Environment Variables**:
   - `NEXT_PUBLIC_SUPABASE_URL` = Project URL
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = Publishable key
4. **Deploy**. Bittiğinde canlı adresi (`https://….vercel.app`) README’ye, rapor kapağına ve teslim formuna yazın.
5. Ortam değişkenini sonradan değiştirirseniz **yeniden deploy** gerekir.
6. (İsteğe bağlı) Supabase **Authentication → URL Configuration → Site URL** alanına canlı adresi yazın.

## D. Canlıda doğrulama (rapor Bölüm 9.6)
| Kontrol | Nasıl? |
|---|---|
| C-01/C-02 İki cihaz | Telefonda ve bilgisayarda aynı hesapla giriş; birinde yapılan işlem diğerinde Stok/Geçmiş’te görünmeli |
| C-03 Personel akışı | `personel@demo.test` → Stok girişi, çıkışı, transfer başlat |
| C-04 Sorumlu akışı | `sorumlu@demo.test` → Transferler’de teslim al/iptal, Sayım, Yeni ürün kartı, ana ekranda uyarılar |
| C-05 Kötü durumlar | Stoktan fazla çıkış (SEN-02); aynı işlemi çift dokunma (SEN-03); personelle Sayım sayfası (SEN-09); yanlış kodla arama (SEN-01); tanımsız birim/kesirli adet (SEN-10) |
| C-06 Bağlantı kopması | Kaydet’e basmadan önce uçak modu → belirsiz uyarısı; bağlantıyı açıp **aynı ekrandan** yeniden gönderin; stok bir kez değişmeli |
| C-07 Eşzamanlılık | İki cihazdan aynı rafta, stoktan büyük toplam çıkışı aynı anda deneyin; biri reddedilmeli |
| C-08 Kalıcılık | Sayfayı yenileyin / çıkış-giriş yapın; veriler korunmalı |

Ekran görüntülerini raporun Bölüm 6’sına (wireframe’lerin yanına) ekleyin.

## E. Sorun giderme
| Belirti | Neden / çözüm |
|---|---|
| “Yapılandırma eksik” | Vercel ortam değişkenleri yok/yanlış → ekleyin ve yeniden deploy edin |
| “Hesabınız henüz etkinleştirilmedi” | `03_demo_users.sql` çalıştırılmadı veya e-posta uyuşmadı |
| Raf listesi / stok boş (personel) | `user_warehouses` ataması yok → `03_demo_users.sql` |
| Girişte “E-posta veya şifre hatalı” | Kullanıcı Supabase’de otomatik onaylı oluşturulmamış veya şifre yanlış |
| Vercel derleme hatası “no Next.js” | Root Directory `app` olarak ayarlanmamış |
| `permission denied` / 401–403 | `01_schema.sql` tamamen çalışmamış olabilir; SQL Editor çıktısındaki hatayı kontrol edin, projeyi sıfırlayıp baştan çalıştırın |
