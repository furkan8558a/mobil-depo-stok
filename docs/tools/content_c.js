const fs = require("fs");
const path = require("path");
const { P, H1, H2, H3, BUL, NUM, SP, BR, table, kv, fig } = require("./lib_docx");
const DG = require("path").join(__dirname, "..", "diagrams") + "/";
const DB = JSON.parse(fs.readFileSync(require("path").join(__dirname, "..", "..", "tests", "results.json"), "utf8"));
const API = JSON.parse(fs.readFileSync(require("path").join(__dirname, "..", "..", "tests", "api_results.json"), "utf8"));
const ok = (r) => (r.passed ? "GEÇTİ" : "KALDI");
const BN = JSON.parse(fs.readFileSync(require("path").join(__dirname, "..", "..", "tests", "bench_results.json"), "utf8"));
const SEED = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "tests", "seed_results.json"), "utf8"));
const WF = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "tests", "workflow_results.json"), "utf8"));
const PT = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "tests", "persistence_results.json"), "utf8"));
const ALL = [...DB, ...SEED, ...WF, ...API, ...PT];
const nDB = DB.filter((r) => r.passed).length, nAPI = API.filter((r) => r.passed).length;

function s7() {
  return [
    H1("7. Geliştirme Yolu, Mimari ve Güvenlik"),
    H2("7.1 Seçilen yol ve gerekçe"),
    P("**Alternatif 1 – Vibe Coding: Supabase + GitHub + Vercel** seçilmiştir. Gerekçe: (1) gereksinimler kalıcı veri, kimlik doğrulama, rol bazlı yetki ve eşzamanlı işlem tutarlılığı içerir; bunların hepsi PostgreSQL (kilit, CHECK, tetikleyici, RLS) ve Supabase Auth ile hazır ve sağlam biçimde karşılanır; (2) arayüz mobil uyumlu bir web uygulaması olduğu için Next.js (React) ile telefonda tarayıcıdan çalışır; (3) GitHub → Vercel zinciri her gönderimde otomatik yayın verir, canlı URL ödev şartıdır. Alternatif 2 (Streamlit) hızlı ama oturum başına yeniden çalışan yapısı nedeniyle mobil, çok kullanıcılı ve işlem odaklı bir arayüz için daha az uygundur; Alternatif 3 (Apps Script + Sheets) ise satır kilidi, kısıt ve RLS gibi veri bütünlüğü araçlarından yoksundur."),
    table(["Katman", "Teknoloji (sürüm)", "Görevi"],
      [["Arayüz", "Next.js 14 (App Router), React 18, TypeScript 5", "Mobil uyumlu istemci; yalnızca yayınlanabilir anahtarla çalışır"],
       ["İstemci kütüphanesi", "@supabase/supabase-js 2", "Oturum ve REST/RPC çağrıları"],
       ["Kimlik", "Supabase Auth", "E-posta/şifre girişi (kullanıcı adı alan adıyla e-postaya çevrilir), JWT, yönetici ekranında signUp ile pasif hesap oluşturma"],
       ["Veri ve iş kuralları", "Supabase PostgreSQL (yerelde 16.x ile test edildi)", "Tablolar, RLS, `rpc_*` fonksiyonları, kısıtlar"],
       ["API katmanı", "PostgREST (Supabase Data API)", "Tablo/RPC’yi HTTP’ye açar, JWT’ye göre rol seçer"],
       ["Sürüm yönetimi / yayın", "GitHub + Vercel (Hobby)", "Kod deposu, otomatik dağıtım, canlı URL"]],
      [2400, 4400, 7770], { size: 18 }),
    SP(120),
    H2("7.2 Mimari ve savunma katmanları"),
    P("Tüm iş kuralları arayüzde değil **veritabanı fonksiyonlarında** (rpc_stock_in, rpc_stock_out, rpc_transfer_request/approve/prepare/ship/receive/cancel, rpc_pr_*, rpc_order_*, rpc_goods_receive, rpc_count_adjust) toplanmıştır. Bu bilinçli bir karardır: arayüz kuralları atlansa bile (konsol, üçüncü taraf istemci) aynı kurallar uygulanır; kural tek yerde olduğu için test edilebilir ve tutarlıdır. İstemci stok, hareket, transfer ve sayım tablolarına **doğrudan yazamaz**: bu tablolar için yazma yetkisi/politikası yoktur."),
    ...fig(DG + "sekil_7_1_mimari.png", 520, "Şekil 7.1 – Çalışma mimarisi ve güvenlik katmanları"),
    H2("7.3 Güvenlik tasarımı"),
    table(["Konu", "Uygulama", "Kanıt"],
      [["Anahtar yönetimi", "İstemcide yalnızca yayınlanabilir (publishable/anon) anahtar `NEXT_PUBLIC_*` değişkeniyle kullanılır. Gizli (secret) ve service-role anahtarı bu projede **hiç kullanılmaz**; depoda `.env` dosyaları `.gitignore` ile dışlanır, yalnızca `.env.example` vardır.", "Depo taraması (aşağıda)"],
       ["En az yetki (GRANT)", "Önce tüm tablo/fonksiyon yetkileri geri alınır; yalnızca gerekli SELECT ve rpc_* EXECUTE yetkileri `authenticated` role verilir. İç fonksiyonlar (`_move`, `_to_base` …) istemciden çağrılamaz.", "API-07"],
       ["Row Level Security", "Tüm tablolarda açık. Okuma: depo yetkisine göre (stok), kendi kayıtları (hareket), sorumlu ve yönetici için tümü. Stok/hareket/transfer/sayım için yazma politikası yok.", "TC-20, TC-23, API-06, API-09"],
       ["Hesap oluşturma", "Yönetici ekranı ayrı, oturum tutmayan bir istemciyle signUp çağırır; hesap PASİF doğar ve rol/depo yetkisi yalnız `rpc_user_set_access` (yalnız yönetici) ile verilir. Gizli anahtar gerekmez; bunun için Supabase’de e-posta doğrulaması kapalı olmalıdır (DEPLOY.md).", "TC-27, TC-31, SD-14"],
       ["Rol yükseltme", "Rol yalnızca veritabanı yöneticisince/sorumlu tarafından değiştirilir; kayıt sırasında gelen `role` metadata’sı yok sayılır; yeni hesap pasif doğar.", "TC-21, TC-27"],
       ["Güvenli fonksiyonlar", "SECURITY DEFINER fonksiyonlar `search_path` sabitlenerek yazılmıştır; kimlik `auth.uid()` ile alınır, istemciden kimlik parametresi alınmaz.", "TC-19, TC-22"],
       ["Arama girdisi", "Arama metni harf/rakam/boşluk/tire/nokta ile sınırlandırılır (filtre enjeksiyonunu önlemek için).", "Kod incelemesi"]],
      [2200, 9000, 3370], { size: 18, zebra: true }),
    P("**Depo taraması:** `service_role`, `sb_secret_`, JWT benzeri (`eyJ…`) ve `SUPABASE_SERVICE` kalıpları için kod deposu tarandı (node_modules ve .next hariç). Uygulama ve veritabanı kodunda eşleşme **yoktur**. Eşleşmeler yalnızca (a) bir diyagram betiğindeki ‘kullanılmaz’ etiketi ve (b) yerel sınama betiklerindeki sandbox sabitlerindedir (yerel PostgreSQL parolası, yerel JWT imza sırrı); bunlar gerçek bir Supabase projesiyle ilgisizdir. Yine de ekip, depoyu paylaşmadan önce taramayı kendi bilgisayarında yeniden çalıştırmalıdır.", { before: 120 }),
    H2("7.4 Geliştirme akışı ve durum"),
    P("Ödev Bölüm 7’deki sekiz adım ve bu çalışmada tamamlanma durumu (dürüst durum tablosu):"),
    table(["Adım", "Durum", "Açıklama"],
      [["1. Gereksinimleri tanımla", { t: "Tamam", fill: "E3F4EC" }, "Bölüm 1–4"],
       ["2. Yapay zekâ destekli ortamda isteği tanımla", { t: "Tamam", fill: "E3F4EC" }, "Bölüm 8 (AI Development Log)"],
       ["3. Arayüzü geliştir", { t: "Tamam (kod)", fill: "E3F4EC" }, "11 sayfa; TypeScript ve üretim derlemesi başarılı. Tarayıcıda elle gezinme/otomasyon testi yapılmadı"],
       ["4. Supabase’e bağla", { t: "Ekip yapacak", fill: "FFF3D6" }, "Şema, seed ve demo kullanıcı betikleri hazır (`db/`); proje oluşturma ve betiklerin çalıştırılması `docs/DEPLOY.md` adımlarıyla yapılır"],
       ["5. Test et", { t: "Kısmen", fill: "FFF3D6" }, "Veritabanı ve HTTP katmanı otomatik test edildi (Bölüm 9). Gerçek bulut ortamı ve telefon testi ekip tarafından yapılacak"],
       ["6. GitHub’a gönder", { t: "Ekip yapacak", fill: "FFF3D6" }, "Yerel git geçmişi hazırlandı; uzak depoya `git push` ekipçe yapılır"],
       ["7. Vercel’e bağla ve yayınla", { t: "Ekip yapacak", fill: "FFF3D6" }, "`docs/DEPLOY.md`"],
       ["8. Canlı URL’yi test et ve teslim et", { t: "Ekip yapacak", fill: "FFF3D6" }, "Bölüm 9.6’daki kontrol listesi"]],
      [3700, 1900, 8970], { size: 18 }),
  ];
}

function s8() {
  const log = [
    ["AI-1", "Claude (Anthropic)", "Ödev belgesindeki tüm gereksinimleri çıkar; üç geliştirme yolunu karşılaştır; ekibin seçeceği yol için gereken kararları listele.",
      "Gereksinim özeti, teslimat listesi, belirsizlikler ve tek bir yönlendirme sorusu (hangi yol?).", "**Kabul.** Ekip Yol A’yı seçti (Next.js + Supabase + Vercel).", "Belge metni ve görseli tam okundu; özetteki maddeler belgeyle karşılaştırıldı."],
    ["AI-2", "Claude (Anthropic)", "Gereksinimlerden veri modeli ve iş kurallarını türet: stok, hareket, transfer, sayım, birimler, roller.",
      "9 tablo, 6 `rpc_*` fonksiyonu, RLS politikaları ve görünümler (`db/01_schema.sql`). Tasarım kararı: iş kuralları veritabanı fonksiyonlarında; transfer iki aşamalı (yolda → teslim alındı).",
      "**Kabul, test sonrası değişiklikle.** Aşağıdaki AI-4/5 kayıtlarındaki bulgularla şema revize edildi.", "31 veritabanı testi, her kural için ‘beklenen–gerçekleşen’ kaydı (Ek A)."],
    ["AI-3", "Claude (Anthropic)", "Eşzamanlı işlemlerde negatif stok ve çift kayıt olmaması için çözüm üret ve kanıtla.",
      "Satır kilidi (`SELECT … FOR UPDATE`), advisory lock ve benzersiz indeks; eşzamanlılık testleri.",
      "**Kabul.** Çıktı yalnızca ‘geçti’ bilgisine bırakılmadı; kilit bilerek kaldırılarak testlerin hata yakalayıp yakalamadığı sınandı (mutasyon testi).",
      "Kilit kaldırılınca iki ayrı denemede 3–4 test kaldı (kayıp güncelleme: 394 ve 397, beklenen 400); TC-06 yarış zamanlamasına bağlı olduğundan bir denemede yakalanamadı. Kilit geri konunca testler geçti; daha güçlü deterministik test için AI-9 kaydına bakınız."],
    ["AI-4", "Claude (Anthropic)", "Arayüzün kullandığı HTTP katmanını (PostgREST + supabase-js + uygulamanın kendi kodu) uçtan uca test eden betik yaz.",
      "14 testlik betik. İlk çalıştırmada araç süreci kapandığı için tüm istekler ağ hatası aldı; ‘reddedilmeli’ testlerden 5’i **sahte biçimde geçti** (ağ hatası ‘red’ sanıldı).",
      "**Reddedildi ve düzeltildi.** Doğrulamalar ağ hatasını red saymayacak, gerçek HTTP durum kodu ve hata kodu arayacak şekilde sıkılaştırıldı; sunucu ve test aynı komutta başlatılan bir çalıştırıcıya (`run_e2e.sh`) alındı.",
      "Düzeltmeden sonra 14/14 gerçek geçiş; API-08’de anon fonksiyon çağrısının 404 (gizli) döndüğü görülüp beklenti 401/403/404 olarak netleştirildi."],
    ["AI-5", "Claude (Anthropic)", "Şemanın güvenlik incelemesini yap: kayıt, rol, anahtar ve görünürlük açıklarını ara.",
      "Bulgu: e-posta kaydı açıksa herkes hesap açıp **aktif** ‘personel’ olarak ürün kataloğunu okuyabiliyordu.",
      "**Değiştirildi.** `profiles.is_active` varsayılanı `false` yapıldı; demo kullanıcı betiği etkinleştirmeyi açıkça yapar; arayüz pasif hesap için açıklayıcı mesaj gösterir.",
      "TC-27 (kayıtlı ama pasif hesap ürün/stok göremez, RPC çağıramaz) eklendi ve geçti; önceki tüm testler yeniden çalıştırıldı."],
    ["AI-6", "Claude (Anthropic)", "Hata mesajlarını kullanıcıya gösterilecek biçime çevir.",
      "‘Yetersiz stok’ ifadesi iki kez geçiyor, sayılar ‘100.000’ gibi gereksiz sıfırlı görünüyordu.",
      "**Değiştirildi.** Sunucu mesajı yalnızca ‘Mevcut: 65, istenen: 8’ bilgisini taşıyacak, açıklama istemcide tek kez verilecek şekilde sadeleştirildi (`trim_scale`).", "API-03 gerçek mesajı doğruladı: “Yetersiz stok, işlem yapılmadı… Mevcut: 100, istenen: 99999.”"],
    ["AI-7", "Claude (Anthropic)", "Kulvarlı iş/süreç akışı, DFD ve ER diyagramlarını betikle üret.",
      "İlk çıktıda kulvar etiketleri kırpılmış, oklar kutulardan geçiyor, bir veri deposu (D3) hiçbir akışa bağlı değildi.",
      "**Değiştirildi.** Çıktılar görsel olarak incelendi; yerleşimler yeniden düzenlendi, D3 akışları eklendi, DFD’ler dikey düzene alındı.", "Üretilen PNG’ler tek tek açılıp okunabilirlik kontrol edildi."],
    ["AI-8", "Claude (Anthropic)", "Aynı işlem anahtarı farklı içerikle gelirse ne olmalı? Önceki sınırlılığı gider.",
      "`request_hash` sütunu ve `_idem_begin(anahtar, parmak izi)`; uyuşmazlıkta E_KEY_REUSED.",
      "**Kabul.** Önceki sürümde sessizce ilk kaydı döndürüyordu; bu sınırlılık raporlanmıştı ve giderildi.", "TC-28: ilk işlem ok; farklı içerik E_KEY_REUSED; aynı içerik duplicate; stok yalnız bir kez değişti."],
    ["AI-9", "Claude (Anthropic)", "Zamanlamaya bağlı yarış testini (TC-06) deterministik bir testle güçlendir.",
      "İlk TC-29 sürümü kilit kaldırıldığında bile **geçti**: Postgres’te `INSERT … ON CONFLICT` ve `UPDATE` satır kilidi bu senaryoda ikinci işlemi zaten bekletiyordu; test kilidi izole etmiyordu.",
      "**Reddedildi ve yeniden tasarlandı.** Yeni TC-29, harici bir oturumla satırı kilitleyip stoku 10→3 yapar; B işlemi kilitli iken başlar. Kilit varsa B güncel stoku (3) görüp reddedilir; yoksa eski stoku (10) okuyup 2 yazar.", "Kilit kaldırıldığında yeni TC-29 5/5 denemede başarısız oldu (balance_after = 2); orijinal şemada 31/31 geçti."],
    ["AI-10", "Claude (Anthropic)", "Hesap etkinleştirme ve depo atamasını SQL yerine uygulamadan yapılabilir kıl; güvenlikten ödün verme.",
      "`rpc_user_set_access` (yalnız sorumlu, kendini kilitleyemez) ve `/users` ekranı. Karar: **rol değişikliği bilerek uygulamaya konmadı** (yetki yükseltme yolu açılmasın).",
      "**Kabul, tasarım kısıtıyla.** İlk testte test yardımcısı Python listesini `text[]` gönderdiği için 42883 hatası verdi; hata üründe değil test yardımcısındaydı, düzeltildi.", "TC-31: personel reddedilir; sorumlu etkinleştirir; etkinleştirme öncesi E_UNAUTHENTICATED, sonrası ok; kendini kilitleme ve rol değiştirme engellenir."],
    ["AI-11", "Claude (Anthropic)", "Arayüzü tarayıcı olmadan görebilmeniz için tek dosyalık çalışan demo hazırla ve doğrula.",
      "`Depo_Stok_Demo.html`: iş kurallarının tarayıcıda simülasyonu. Doğrulamada test düzeneği hatası çıktı (script metni sayfa metnine karıştığı için bir kontrol yanlış başarısız oldu); demo kodu değil test düzeltildi.",
      "**Kabul.** Demo gerçek Supabase’e bağlı değildir ve ekranda ‘DEMO’ olarak etiketlidir.", "jsdom ile 27 kontrol (roller, birimler, idempotency, transfer, sayım, iptal, ekranlar) geçti."],
    ["AI-12", "Claude (Anthropic)", "SwiftStock isteminin yeni şartlarını uygula: üç rol (yönetici ayrı), personelin yalnız kendi hareketleri, kapsamlı dashboard, filtreli geçmiş, kurumsal tema, geri tuşu.",
      "Rol modeli yeniden tasarlandı: yönetici yalnız izler ve kullanıcıları yönetir; stok işlemleri yalnız personele; ürün/depo yazma yetkisi tamamen kaldırıldı; `v_alerts`, `v_stock_by_*`, `v_daily_movements` görünümleri; `rpc_user_set_access` yönetici-only ve rol atayabilir.",
      "**Kabul, çelişkiyle.** İstem ‘demo şifrelerini ver’ ve ‘şifreleri kaynak kodda saklama’ derken çelişiyordu; şifreler depoda tutulmadı, ekibe ayrı verilir. Ürün kartı ekranı ‘gereksiz özellik ekleme’ kuralı gereği kaldırıldı.", "SD-01…SD-17 (yeni seed ve üç rol testi) ve eski paketin yeni kurallara uyarlanmış hali: 31/31."],
    ["AI-13", "Claude (Anthropic)", "Eski testleri yeni kataloğa taşı ve kilit testini koru.",
      "Eşleme sırasında TC-29’un kilidi yanlış rafa bağlandı (var olmayan satır): test kilitsiz geçmeye başlamadı, tam tersine kilit hiç tutulmadığı için **başarısız oldu**.",
      "**Hata test düzeneğinde bulundu ve düzeltildi.** Testin gerçekten kilidi sınadığı, yanlış eşlemenin hemen hata verdiği görüldü; bu da testin etkinliğinin ek bir kanıtıdır.", "TC-29 ve tüm paket 31/31 (3 ardışık çalıştırma)."],
    ["AI-14", "Claude (Anthropic)", "Yeni tek dosyalık demoyu üç rol, geri tuşu ve seed verisiyle yaz ve doğrula.",
      "jsdom testinde bir kontrol başarısız oldu: noktalı kullanıcı adı (`yeni.kisi`) test yardımcısında yanlış çözümlendi.",
      "**Test yardımcısı düzeltildi, demo koduna dokunulmadı.** Ürün kodundaki hata değil, testteki ifadeydi.", "Demo: 50/50 kontrol."],
  ];
  const out = [
    H1("8. AI Development Log"),
    P("Bu kayıt, projenin analiz, tasarım, kod ve test çıktılarının üretildiği **Claude oturumundaki gerçek etkileşimleri** özetler (Ödev Bölüm 10: en az 5 etkileşim). Hiçbir kayıt kurgusal değildir; bulguların tamamı oturumdaki araç çıktılarına dayanır. **Ekibe not:** Başka araçlar (ChatGPT, Gemini, Copilot vb.) kullandıysanız bu tabloya kendi gerçek etkileşimlerinizi ekleyin; ayrıca her kaydın doğrulama sütununu kendi gözünüzle yeniden kontrol edin ve ‘Ekip onayı’ sütununu doldurun. Jüri yapay zekâ çıktısını **anlayıp anlamadığınızı** değerlendirecektir."),
    table(["No", "Araç", "İstek (özet)", "Yapay zekâ çıktısı", "Karar: kabul / değişiklik / ret", "Doğrulama", "Ekip onayı"],
      log.map((l) => [{ t: l[0], bold: true }, l[1], l[2], l[3], l[4], l[5], "[imza/not]"]),
      [700, 1100, 2700, 3300, 2900, 2800, 1070], { size: 15, zebra: true, cantSplit: false }),
    SP(120),
    H2("8.1 Yapay zekâ kullanımının sınırları ve ekip sorumluluğu"),
    BUL("Yapay zekâ **tek başına doğru kabul edilmemiştir**: iki kez kendi çıktısındaki hata (sahte geçen test, güvenlik açığı) testle yakalanıp düzeltilmiştir."),
    BUL("Kod ve diyagramlar ekibin savunması için tasarlanmıştır: her önemli karar `docs/Savunma_Rehberi` içinde gerekçesiyle açıklanır. Ekip, savunmada her adımı kendi başına anlatabilmelidir."),
    BUL("Gerçekleştirilmeyen işler (canlı yayın, gerçek cihaz testi, otomasyonlu tarayıcı testi) raporda ‘yapıldı’ diye yazılmamıştır."),
  ];
  return out;
}

function s9() {
  const key = ["TC-03", "TC-04", "TC-05", "TC-28", "TC-29", "TC-08", "TC-11", "TC-12", "TC-18", "TC-20", "TC-27", "TC-31", "SD-04", "SD-09", "SD-12", "SD-14", "API-15"];
  const pick = ALL.filter((r) => key.includes(r.id));
  return [
    H1("9. Test ve Doğrulama"),
    H2("9.1 Test stratejisi"),
    P("Test üç katmanda yürütüldü: **(1) Veritabanı katmanı:** gerçek PostgreSQL 16 üzerinde, `authenticated` rolü ve JWT ‘sub’ ayarıyla (Supabase ile aynı yetki modeli), her çağrı ayrı bir işlemde; **(2) HTTP/API katmanı:** gerçek PostgREST (Supabase Data API’nin kullandığı bileşen) + supabase-js + **uygulamanın kendi `callRpc` ve hata ayrıştırma kodu**, HS256 ile imzalanmış JWT’lerle; **(3) Statik ve derleme denetimi:** TypeScript tip denetimi ve Next.js üretim derlemesi. Eşzamanlılık testlerinde gerçek iş parçacıkları ve ayrı bağlantılar kullanıldı."),
    H2("9.2 Sonuç özeti"),
    table(["Katman", "Test sayısı", "Geçen", "Kalan", "Çalıştırma"],
      [["Veritabanı (iş kuralı, güvenlik, eşzamanlılık)", String(DB.length), String(nDB), String(DB.length - nDB), "`python3 tests/run_db_tests.py`"],
       ["Seed, demo etkinlik ve dört rol", String(SEED.length), String(SEED.filter((r) => r.passed).length), String(SEED.filter((r) => !r.passed).length), "`python3 tests/run_seed_tests.py`"],
       ["İş akışları: 5 aşamalı transfer, 8 aşamalı satın alma, satın alma rolü, kullanıcı yönetimi", String(WF.length), String(WF.filter((r) => r.passed).length), String(WF.filter((r) => !r.passed).length), "`python3 tests/run_workflow_tests.py`"],
       ["HTTP/API uçtan uca (PostgREST + supabase-js + uygulama kodu)", String(API.length), String(nAPI), String(API.length - nAPI), "`app/tests/run_e2e.sh`"],
       ["Kalıcılık (PostgreSQL yeniden başlatma)", String(PT.length), String(PT.filter((r) => r.passed).length), String(PT.filter((r) => !r.passed).length), "`python3 tests/run_persistence_test.py`"],
       ["Arayüz demosu (jsdom: tek giriş formu, 4 rol, iki iş akışı, kalıcılık)", "53", "53", "0", "`node tests/demo_jsdom_test.js`"],
       ["TypeScript tip denetimi ve Next.js üretim derlemesi (16 sayfa)", "2", "2", "0", "`npx tsc --noEmit`, `next build`"]],
      [5400, 1300, 1000, 1000, 5870], { size: 18 }),
    P("Kararlılık: veritabanı test paketi (31 test) son şemayla art arda **5 kez** çalıştırıldı, 5’inde de tüm testler geçti (eşzamanlılık testlerinde dalgalanma gözlenmedi).", { before: 100 }),
    H2("9.3 Seçilmiş testler (beklenen ve gerçekleşen)"),
    P("Ödev şartı en az 8 senaryodur; aşağıda 10 temsili test, ve en az bir eşzamanlılık/çift işlem testi (TC-05, TC-06) verilmiştir. Tüm testler Ek A’dadır."),
    table(["Test", "Senaryo", "Açıklama", "Beklenen", "Gerçekleşen", "Sonuç"],
      pick.map((r) => [{ t: r.id, bold: true }, r.scenario, r.name, r.expected, String(r.actual), { t: ok(r), fill: r.passed ? "E3F4EC" : "FBE9E7" }]),
      [800, 1100, 3300, 3200, 5270, 900], { size: 15, zebra: true }),
    H2("9.4 Mutasyon testi: testler gerçekten hata yakalıyor mu?"),
    P("Testlerin ‘her zaman geçen’ testler olmadığını göstermek için, korumanın özünü oluşturan iki mekanizma (stok satırı kilidi ve idempotency kilidi) geçici olarak kaldırıldı ve paket yeniden çalıştırıldı:"),
    table(["Koşul", "Sonuç", "Gözlem"],
      [["Orijinal şema (son sürüm)", { t: "31/31 geçti (5 ardışık çalıştırmada)", fill: "E3F4EC" }, "—"],
       ["Kilitler kaldırıldı – 1. deneme (26 testlik sürüm)", { t: "22/26 geçti, 4 kaldı", fill: "FBE9E7" }, "TC-05, TC-06 (iki kullanıcı 10 adetten 8’er çıkardı, ikisi de ‘başarılı’), TC-07 (stok 394, beklenen 400 → 6 adetlik kayıp güncelleme), TC-26"],
       ["Kilitler kaldırıldı – 2. deneme (27 testlik sürüm)", { t: "24/27 geçti, 3 kaldı", fill: "FBE9E7" }, "TC-05, TC-07 (stok 397, beklenen 400 → 3 adetlik kayıp), TC-26 yakalandı; TC-06 bu çalıştırmada yarış oluşmadığı için **yakalanamadı**"],
       ["Kilit kaldırıldı – TC-29 (kilidi izole eden deterministik test), 5 deneme", { t: "5/5 denemede TC-29 kaldı", fill: "FBE9E7" }, "Harici bir işlem satırı kilitleyip stoku 10→3 yaparken B işlemi eski stoku (10) okuyup 2 yazdı: balance_after = 2 (doğrusu 3). Kayıp güncelleme her denemede aynı biçimde yakalandı"],
       ["Orijinal şema geri yüklendi", { t: "31/31 geçti", fill: "E3F4EC" }, "Dosya karşılaştırmasıyla geri yükleme doğrulandı"]],
      [3800, 3200, 7570], { size: 18 }),
    P("**Yorum:** Kilit olmadan yarış hatası her çalıştırmada aynı biçimde ortaya çıkmaz (zamanlamaya bağlıdır); yine de her iki denemede de TC-05, TC-07 ve TC-26 hatayı yakaladı ve kayıp güncelleme ölçülebildi. TC-06 gibi tek seferlik iki isteğe dayanan testler, tek başına kanıt değildir; bu yüzden TC-07 (40 işlem) ve TC-26 (defter mutabakatı) birlikte değerlendirilir. Bu zayıflık TC-29 ile giderilmiştir: zamanlamaya bağlı değil, kilidi dışarıdan tutarak ikinci işlemin güncel stoku görmesini sınar (AI-9).", { before: 120 }),
    H2("9.5 Test edilmeyen / ölçülmeyen konular"),
    BUL("**Performans:** yalnızca yerel ortamda ölçüldü (Bölüm 9.5b); bulut, mobil ağ ve yüksek yük altındaki gecikme ölçülmedi."),
    BUL("**Giriş akışı:** Supabase Auth (GoTrue) bu testlerde yoktu; JWT’ler yerelde imzalandı. Giriş ekranı ve gerçek oturum yenileme canlıda denenmelidir."),
    BUL("**Tarayıcı arayüzü:** Otomatik gerçek-tarayıcı testi yapılamadı (tarayıcı indirmesi ortamda engelliydi). Sayfalar derlendi ve tip denetiminden geçti; tek dosyalık arayüz demosu (`docs/Depo_Stok_Demo.html`) ayrıca 50 jsdom kontrolüyle sınandı (üç rol, geri tuşu, kurallar). Gerçek uygulamanın gerçek tarayıcıda elle gezinmesi ekip tarafından yapılmalıdır."),
    BUL("**Gerçek bulut ortamı:** Supabase bulut projesi, Vercel dağıtımı, farklı cihazlar ve ağlar test edilmedi."),
    H2("9.5b Performans ölçümü (yerel)"),
    P("Ölçüm `app/tests/run_bench.sh` ile aynı makinede PostgreSQL + PostgREST üzerinden yapıldı; **ağ gecikmesi içermez**, bulut veya telefon sonuçlarını temsil etmez. Yalnızca veritabanı ve kural zincirinin maliyetini gösterir."),
    table(["Ölçüm", "n", "p50", "p95", "p99", "Not"],
      [["Stok girişi RPC, ardışık, tek istemci", String(BN.stok_girisi_RPC_ardisik.n), BN.stok_girisi_RPC_ardisik.p50_ms + " ms", BN.stok_girisi_RPC_ardisik.p95_ms + " ms", BN.stok_girisi_RPC_ardisik.p99_ms + " ms", "Tam kural zinciri dahil (yetki, idempotency, kilit, yazma)"],
       ["Ürün arama (birim listesiyle), ardışık", String(BN.urun_arama_ardisik.n), BN.urun_arama_ardisik.p50_ms + " ms", BN.urun_arama_ardisik.p95_ms + " ms", BN.urun_arama_ardisik.p99_ms + " ms", "En fazla 8 sonuç"],
       ["Stok girişi RPC, 10 eşzamanlı istemci, AYNI satır", String(BN.stok_girisi_RPC_10_es_zamanli_istemci.n), BN.stok_girisi_RPC_10_es_zamanli_istemci.p50_ms + " ms", BN.stok_girisi_RPC_10_es_zamanli_istemci.p95_ms + " ms", BN.stok_girisi_RPC_10_es_zamanli_istemci.p99_ms + " ms", "≈ " + BN.stok_girisi_RPC_10_es_zamanli_istemci.islem_sn + " işlem/sn; en kötü durum (tek sıcak satır, kilit kuyruğu)"]],
      [4800, 700, 1200, 1200, 1200, 5470], { size: 17 }),
    P("Yorum: aynı ürün-rafa yazan istemciler satır kilidi nedeniyle sıraya girer (istenen davranış); farklı ürün/raflarda işlemler paralel ilerler. Ölçüm sonunda defter uyumsuzluğu **" + BN.olcum_sonrasi_defter_uyumsuz_satir + "** satırdır.", { before: 100 }),
    H2("9.6 Canlı sistemde ekibin dolduracağı kontrol listesi"),
    P("Aşağıdaki tablo, Ödev Bölüm 9 ve 11 için canlı yayından sonra **ekip tarafından** doldurulmalıdır. Bilerek boş bırakılmıştır."),
    table(["No", "Kontrol", "Cihaz / tarayıcı", "Tarih", "Gerçekleşen", "Sonuç"],
      [["C-01", "Canlı URL telefonda açılıyor, giriş yapılıyor", "[ ]", "[ ]", "[ ]", "[ ]"],
       ["C-02", "Aynı hesapla ikinci cihazdan giriş ve veri tutarlılığı", "[ ]", "[ ]", "[ ]", "[ ]"],
       ["C-03", "Personel: giriş, çıkış, transfer uçtan uca", "[ ]", "[ ]", "[ ]", "[ ]"],
       ["C-04", "Sorumlu: sayım düzeltme, transfer iptali, kritik uyarı", "[ ]", "[ ]", "[ ]", "[ ]"],
       ["C-05", "En az 4 kötü durum (örn. SEN-02, 03, 06, 09) canlıda gösterildi", "[ ]", "[ ]", "[ ]", "[ ]"],
       ["C-06", "Uçak modunda kayıt denemesi ve aynı işlemin yeniden gönderimi (SEN-04)", "[ ]", "[ ]", "[ ]", "[ ]"],
       ["C-07", "İki cihazdan eş zamanlı son stok çıkışı (SEN-05)", "[ ]", "[ ]", "[ ]", "[ ]"],
       ["C-08", "Sayfa yenilemeden sonra verinin korunması", "[ ]", "[ ]", "[ ]", "[ ]"]],
      [800, 6200, 2200, 1400, 2400, 1570], { size: 17 }),
  ];
}

function s10() {
  const rows = [
    ["F01", "SEN-12, 13", "5.2 (1), DFD 1.0", "profiles", "Giriş", "Supabase Auth; `app_role()`", "TC-19, TC-22, API-08"],
    ["F02", "SEN-09, 13", "DFD 1.0", "profiles.role", "Menü/rol", "RLS + fonksiyon rol kontrolü", "TC-11, TC-18, TC-21"],
    ["F03", "SEN-06", "DFD 4.1", "user_warehouses", "Raf seçici", "`_require_warehouse_access`", "TC-10, TC-15, API-09"],
    ["F04", "SEN-01", "5.2 (3)", "products", "Ürün arama", "ürün seçici sorgusu", "TC-14, API-01"],
    ["F05", "SEN-16", "DFD 7.0", "products", "Yeni ürün kartı", "RLS ekleme politikası + CHECK", "API-12"],
    ["F06", "SEN-03, 10, 11", "5.2, DFD 3.0", "stock, stock_transactions", "Giriş formu", "`rpc_stock_in`", "TC-01, TC-12, TC-13, API-02"],
    ["F07", "SEN-02, 05", "5.3a, DFD 4.x", "stock, stock_transactions", "Çıkış formu", "`rpc_stock_out`", "TC-02, TC-03, TC-06, TC-07"],
    ["F08", "SEN-08, 14", "5.3b, DFD 5.x", "transfers, stock_transactions", "Transfer", "`rpc_transfer_request … rpc_transfer_receive`", "TC-08, TC-09, TC-10, TC-17"],
    ["F09", "SEN-08, 09", "5.3b, DFD 5.4", "transfers", "Transferler (iptal)", "`rpc_transfer_cancel`", "TC-11, API-10"],
    ["F10", "SEN-07, 09", "DFD 6.0", "stock_counts", "Sayım", "`rpc_count_adjust`", "TC-18, API-11"],
    ["F11", "SEN-08", "DFD 2.0", "stock", "Stok sorgula", "`v_stock_overview`", "TC-23, API-09"],
    ["F12", "SEN-03", "DFD 8.0", "stock_transactions", "Geçmiş", "`v_history` + RLS", "TC-23, API-09"],
    ["F13", "SEN-15", "DFD 8.0", "products.critical_level", "Ana ekran", "`v_critical_stock`", "TC-23, API-09"],
    ["F14", "SEN-08", "DFD 8.0", "transfers", "Ana ekran, transferler", "`v_open_transfers.is_overdue`", "API-10"],
    ["F15", "SEN-10", "DFD 4.3", "product_units", "Birim seçici", "`_to_base`", "TC-12, TC-08"],
    ["F16", "SEN-06, 10", "5.2 (6)", "—", "Onay ekranı", "istemci (2 adımlı form)", "Elle gösterim (canlı)"],
    ["F17", "SEN-02, 04", "5.2 (7)", "—", "Hata/uyarı", "`parseError`, `callRpc`", "API-03, API-05"],
    ["F18", "SEN-13", "DFD 1.0", "profiles, user_warehouses", "Kullanıcı yetkileri", "`rpc_user_set_access`", "TC-31"],
    ["N03", "SEN-13", "—", "tüm tablolar", "—", "GRANT/RLS", "TC-20, TC-22, API-06, API-07"],
    ["N04", "SEN-03, 05", "5.3a", "stock_transactions", "—", "kilit + indeks", "TC-05, TC-06, TC-07, TC-26"],
    ["N05", "SEN-07", "—", "stock_transactions", "Geçmiş", "tetikleyici", "TC-24"],
  ];
  return [
    H1("10. İzlenebilirlik Matrisi"),
    P("Her gereksinim; ilgili senaryo, süreç/DFD, veri varlığı, ekran, uygulama bileşeni (RPC/görünüm) ve test ile uçtan uca bağlanmıştır (Ödev Bölüm 13: analiz–tasarım–uygulama–test tutarlılığı). Test numaraları Ek A’dadır."),
    table(["Gereksinim", "Senaryo", "Süreç / DFD", "Veri varlığı", "Ekran", "Uygulama bileşeni", "Test"],
      rows.map((r) => [{ t: "GER-" + r[0], bold: true }, ...r.slice(1)]), [1100, 1500, 2100, 2300, 1700, 3000, 2870], { size: 15, zebra: true }),
  ];
}

function s11() {
  return [
    H1("11. Sonuç ve Değerlendirme"),
    H2("11.1 Neler başarıldı?"),
    BUL("Gereksinimden teste kadar izlenebilir bir zincir kuruldu: 21 işlevsel + 11 işlevsel olmayan gereksinim, 16 iş kuralı, 18 senaryo, 14 kabul ölçütü, 22 senaryolu test matrisi."),
    BUL(`Stok bütünlüğü üç katmanda savunuldu (arayüz kontrolü, fonksiyon içi kural, veritabanı kısıtı) ve ${DB.length + API.length} otomatik testle doğrulandı; mutasyon testiyle testlerin etkinliği gösterildi.`),
    BUL("Güvenlik, ‘istemciye güvenme’ ilkesiyle tasarlandı: gizli anahtar yok, yazma yetkisi yok, rol istemciden alınmıyor, yeni hesap pasif."),
    H2("11.2 Sınırlılıklar (dürüst değerlendirme)"),
    BUL("Canlı yayın, gerçek cihaz testi ve tarayıcı otomasyonu bu çalışmada yapılmadı; ilgili ekip adımları Bölüm 7.4 ve 9.6’dadır."),
    BUL("Çevrimdışı çalışma ve işlem kuyruğu yoktur; bağlantı kopmasında güvenli yeniden gönderim vardır."),
    BUL("Ürün ve depo tanımları için yönetim ekranı yoktur; istem gereği veritabanından yönetilir (db/ betikleri). Rol değişikliği yalnız yönetici ekranından yapılır; ilk yönetici hesabı SQL ile atanır."),
    BUL("Kamera ile barkod/QR okutma uygulanmadı; barkod metin olarak aranır."),
    BUL("Yetkili ama yanlış raf/birim seçimi sistemce saptanamaz (SEN-06, SEN-10); onay ekranı ve geçmiş izleme ile azaltılır."),
        BUL("Performans yalnızca yerelde ölçüldü; bulut/mobil ağ ve çok büyük veri hacmi için sayfalama, ek indeks ve yük testi gerekebilir."),
    H2("11.3 Geliştirme önerileri"),
    BUL("Kamera ile barkod okutma; çevrimdışı kuyruk; kullanıcı/depo yönetim ekranı; parti/seri ve son kullanma tarihi; bildirimler (e-posta/push); Playwright ile otomatik arayüz testleri; Supabase Auth için çok faktörlü doğrulama."),
    H2("11.4 Teslim öncesi kontrol listesi (Ödev Bölüm 14)"),
    table(["Madde", "Durum", "Not"],
      [["Problem tanımı, kapsam, paydaş analizi", { t: "Hazır", fill: "E3F4EC" }, "Bölüm 1–2"],
       ["Gereksinimler ve en az 10 kötü durum senaryosu", { t: "Hazır", fill: "E3F4EC" }, "16 senaryo; Bölüm 3–4"],
       ["İş akışı, süreç akışı, DFD (bağlam, 0, 1), veri modeli", { t: "Hazır", fill: "E3F4EC" }, "Bölüm 5"],
       ["Ekran akışı ve hata durumları (≥ 2)", { t: "Hazır (wireframe)", fill: "E3F4EC" }, "Bölüm 6; gerçek ekran görüntüleri canlıdan eklenecek"],
       ["Çalışan sistem, canlı URL, 2 rol", { t: "Kod hazır; yayın ekipte", fill: "FFF3D6" }, "`docs/DEPLOY.md`"],
       ["Gizli anahtar yok, RLS var", { t: "Hazır", fill: "E3F4EC" }, "Bölüm 7.3; ekip deposunu yeniden taramalı"],
       ["GitHub: ≥ 5 anlamlı commit, README", { t: "Hazır; push ekipte", fill: "FFF3D6" }, "Yerel git geçmişi ve README hazır"],
       ["≥ 8 test senaryosu, eşzamanlılık testi, 2. cihaz testi", { t: "Kısmen", fill: "FFF3D6" }, "Otomatik testler tamam; 2. cihaz testi ekipte (C-02)"],
       ["AI Development Log (≥ 5 etkileşim)", { t: "Hazır; ekip onaylayacak", fill: "FFF3D6" }, "Bölüm 8"],
       ["Canlı URL, GitHub, test hesapları ilk sayfada", { t: "Alanlar hazır; değerler ekipte", fill: "FFF3D6" }, "Kapak sayfası"],
       ["Asansör sunumu ve canlı demo", { t: "Senaryo hazır", fill: "FFF3D6" }, "`docs/Savunma_Rehberi`"]],
      [6000, 2800, 5770], { size: 18 }),
  ];
}

function ekA() {
  const all = [...DB, ...SEED, ...WF, ...API, ...PT].map((r) => ({ ...r, scenario: r.scenario || "" }));
  return [
    H1("Ek A – Tüm Test Sonuçları (Beklenen ve Gerçekleşen)"),
    P(`Toplam ${all.length} test: ${all.filter((r) => r.passed).length} geçti, ${all.filter((r) => !r.passed).length} kaldı. Tablo, test çıktı dosyalarından (\`tests/results.json\`, \`tests/api_results.json\`) otomatik üretilmiştir; elle düzenlenmemiştir.`),
    table(["ID", "Senaryo / test", "Beklenen", "Gerçekleşen", "Sonuç"],
      all.map((r) => [{ t: r.id, bold: true }, [`${r.scenario ? "(" + r.scenario + ") " : ""}${r.name}`], r.expected, String(r.actual), { t: ok(r), fill: r.passed ? "E3F4EC" : "FBE9E7" }]),
      [900, 4500, 3500, 4500, 1170], { size: 14, zebra: true, cantSplit: false }),
  ];
}

function ekB() {
  return [
    H1("Ek B – Kaynakça"),
    P("Aşağıdaki kaynaklar bu çalışmada erişilerek doğrulanmıştır (erişim tarihi: 28.10.2026). Tasarım kararlarının dayanağı olarak kullanılmıştır; içerikler birebir kopyalanmamıştır."),
    NUM("Supabase. “Understanding API keys.” Supabase Docs. https://supabase.com/docs/guides/api/api-keys – yayınlanabilir (publishable) ve gizli (secret) anahtar ayrımı; istemcide yalnızca yayınlanabilir anahtar kullanımı.", "ref"),
    NUM("Supabase. “Migrating to publishable and secret API keys.” Supabase Docs. https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys – eski anon/service_role anahtarlarından yeni anahtar modeline geçiş.", "ref"),
    NUM("Supabase. “Upcoming changes to Supabase API Keys.” Supabase Changelog. https://supabase.com/changelog/29260-upcoming-changes-to-supabase-api-keys", "ref"),
    NUM("PostgreSQL Global Development Group. “13.3. Explicit Locking.” PostgreSQL Documentation. https://www.postgresql.org/docs/18/explicit-locking.html – satır düzeyi kilitler (`SELECT … FOR UPDATE`) ve kilit davranışı (bu çalışmada sürüm 16 ile test edilmiştir; ilke sürümler arasında aynıdır).", "ref"),
    NUM("PostgREST. “PostgREST v16.5 release.” GitHub. https://github.com/PostgREST/postgrest/releases/tag/v16.5 – yerel HTTP katmanı testlerinde kullanılan sürüm.", "ref"),
    P("Next.js, React, supabase-js ve Graphviz için kullanılan paket sürümleri `app/package.json` ve `docs/tools/` içindeki betiklerde kayıtlıdır. Ödev belgesi: “CENG 409 – 2026-2027 Dönem Projesi” (öğretim elemanı tarafından verilmiştir).", { before: 100 }),
  ];
}

module.exports = { s7, s8, s9, s10, s11, ekA, ekB };
