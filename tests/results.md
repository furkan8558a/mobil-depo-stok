# Veritabani Test Sonuclari

Toplam: 33, Basarili: 33, Basarisiz: 0

| ID | Senaryo | Test | Beklenen | Gerceklesen | Sonuc |
|---|---|---|---|---|---|
| TC-01 | Ana akis | Personel stok girisi yapar; stok artar, hareket kullaniciyla kaydedilir | stok 60 -> 70, hareket kaydi user_id=personel | stok 40 -> 50, user_ok=True | GECTI |
| TC-02 | Ana akis | Personel stok cikisi yapar; stok azalir | stok 70 -> 65 | stok 50 -> 45 | GECTI |
| TC-02b | Madde 6 | Stok cikisinda neden zorunlu; 'diger' icin aciklama zorunlu; neden kayda islenir | E_REASON_REQUIRED x3 (stok ve hareket sabit); gecerli neden ok ve reason_code=fire_hurda | E_REASON_REQUIRED, E_REASON_REQUIRED, E_REASON_REQUIRED; ok, reason_code=fire_hurda, yeni hareket=1, stok 45->44 | GECTI |
| TC-02c | Madde 15 | 2FA acik hesap kod girmeden islem yapamaz; kodla yapar; 2FA kapaliysa normal calisir | aal1+2FA: E_UNAUTHENTICATED; aal2: ok; 2FA kapali aal1: ok (toplam 2 yeni hareket) | ('err', 'E_UNAUTHENTICATED'), ok, ok, yeni hareket=2 | GECTI |
| TC-03 | SEN-02 | Mevcut stoktan buyuk cikis engellenir | E_INSUFFICIENT_STOCK, stok ve hareket sayisi degismez | E_INSUFFICIENT_STOCK, stok=42, yeni hareket=0 | GECTI |
| TC-04 | SEN-03, SEN-04 | Ayni islem anahtariyla ikinci gonderim stogu tekrar dusmez | ikinci cagri duplicate=true; stok yalniz 1 kez -100; tek hareket kaydi | duplicate=True, stok 1350->1250, hareket=1 | GECTI |
| TC-05 | SEN-03, SEN-04 | 10 es zamanli ayni anahtarli istek: yalniz biri islenir | 10 cagri basarili, 1 yeni islem, stok -50, 1 hareket | basarili=10, yeni=1, stok 400->350, hareket=1 | GECTI |
| TC-06 | SEN-05 | Iki kullanici ayni anda stoktan 8'er adet cikarir (stok 10) | biri basarili, digeri E_INSUFFICIENT_STOCK; son stok 2; negatif yok | ['E_INSUFFICIENT_STOCK', 'ok'], son stok=2 | GECTI |
| TC-07 | SEN-05 | 40 es zamanli islem (20 giris/20 cikis) sonrasi stok = baslangic + toplam hareket | stok = 100 + 3*girisler - 3*cikislar | giris=20, cikis=20, stok=100, beklenen=100 | GECTI |
| TC-08 | SEN-08, SEN-10 | Transfer (2 koli=200 adet) 5 asama: talep/onay/hazirlik stogu degistirmez; sevkiyatta kaynaktan duser; teslimde hedefe eklenir | ilk 3 asamada stok sabit; sevkiyatta kaynak -200, transferdeki stok=200; teslim sonrasi toplam eski degerine doner (cift sayim yok) | sabit=True; sevkiyatta fark=200, transferdeki=200; teslim sonrasi fark=0, durum=teslim_alindi | GECTI |
| TC-09 | SEN-03, SEN-08 | Ayni transfer ikinci kez teslim alinirsa stok tekrar eklenmez | duplicate=true; hedef stok degismez | duplicate=True, hedef stok 300->300 | GECTI |
| TC-10 | SEN-06, SEN-08 | Hedef depoda yetkisi olmayan personel transferi teslim alamaz | E_FORBIDDEN_WAREHOUSE; transfer 'sevkiyatta' kalir | E_FORBIDDEN_WAREHOUSE, durum=sevkiyatta | GECTI |
| TC-11 | SEN-08, SEN-09 | Transfer iptali: personel reddedilir, gerekcesiz reddedilir, sorumlu iptal edince stok kaynaga doner | E_FORBIDDEN_ROLE; E_REASON_REQUIRED; ok ve stok +3 | E_FORBIDDEN_ROLE; E_REASON_REQUIRED; ok, stok 39->42 | GECTI |
| TC-12 | SEN-10 | Birim kontrolu: tanimsiz birim ve kesirli adet reddedilir; 1.5 koli=30 adet kabul edilir | E_BAD_UNIT; E_BAD_QTY; ok | E_BAD_UNIT ; E_BAD_QTY ; ok | GECTI |
| TC-13 | SEN-11 | Sifir, negatif, asiri buyuk ve bos miktar reddedilir | 4 x E_BAD_QTY | E_BAD_QTY ; E_BAD_QTY ; E_BAD_QTY ; E_BAD_QTY | GECTI |
| TC-14 | SEN-01 | Sistemde olmayan urun icin islem reddedilir | E_PRODUCT_NOT_FOUND | E_PRODUCT_NOT_FOUND | GECTI |
| TC-15 | SEN-06 | Atanmamis depoda islem yapilamaz | E_FORBIDDEN_WAREHOUSE, stok degismez | E_FORBIDDEN_WAREHOUSE, stok 72->72 | GECTI |
| TC-16 | SEN-06 | Pasif rafa giris / pasif rafa transfer reddedilir | 2 x E_LOCATION_INACTIVE | E_LOCATION_INACTIVE; E_LOCATION_INACTIVE | GECTI |
| TC-17 | SEN-14 | Kaynak ve hedef ayni depo ise transfer talebi reddedilir | E_SAME_WAREHOUSE | E_SAME_WAREHOUSE | GECTI |
| TC-18 | SEN-07, SEN-09 | Sayim duzeltme: personel reddedilir, gerekcesiz reddedilir, sorumlu ile fark -12.5 lt islenir | E_FORBIDDEN_ROLE; E_REASON_REQUIRED; ok, sayim kaydi diff=-12.5, stok guncellenir | E_FORBIDDEN_ROLE; E_REASON_REQUIRED; ok, diff=-12.500, stok=87.5 | GECTI |
| TC-19 | SEN-12 | Oturumsuz veya pasife alinmis kullanici islem yapamaz | 2 x E_UNAUTHENTICATED | E_UNAUTHENTICATED; E_UNAUTHENTICATED | GECTI |
| TC-20 | SEN-13 | Personel tarayicidan tablolara dogrudan yazmayi dener (RLS/GRANT) | 6 deneme de engellenir; rol 'personel' kalir, stok 99999 olmaz | engellenen=6/6, rol=personel, stok=72 | GECTI |
| TC-21 | SEN-13 | Kayit metadata'sinda role='sorumlu' gonderilse bile yeni hesap 'personel' olur | role = personel | personel | GECTI |
| TC-22 | SEN-13 | Giris yapmamis (anon) kullanici veri okuyamaz ve RPC cagiramaz | 2 x izin reddedildi | ERROR:  permission denied for table products; ERROR:  permission denied for function rpc_stock_in | GECTI |
| TC-23 | Rol yetkisi | Gorunurluk: MAM personeli ANA stokunu goremez; personel yalniz kendi hareketlerini gorur; kritik uyari yalniz sorumluda | MAM->ANA=0; sorumlu>0; personel gecmisinde 1 kullanici; kritik personel=0, sorumlu>0 | MAM->ANA=0; sorumlu=17; kullanici=1; kritik p=0 s=4 | GECTI |
| TC-24 | Denetim | Stok hareket kaydi tablo sahibi dahil degistirilemez/silinemez | UPDATE ve DELETE E_IMMUTABLE ile reddedilir | update_engel=True, delete_engel=True | GECTI |
| TC-25 | SEN-02 | Veritabani duzeyinde negatif stok CHECK kisitiyla engellenir (son savunma hatti) | check_violation (23514) | True | GECTI |
| TC-26 | Veri tutarliligi | Tum testlerden sonra her stok satiri hareket defteri toplamina esit ve negatif stok yok | uyumsuz satir=0, negatif=0 | uyumsuz=0, negatif=0 | GECTI |
| TC-27 | SEN-13 | Kendi kendine kayit olan hesap PASIF dogar; urun/stok okuyamaz, islem yapamaz (deposu atanmis olsa bile) | is_active=false; urun sayisi 0; stok 0 satir; RPC E_UNAUTHENTICATED | is_active=False; urun=0; stok=0; rpc=E_UNAUTHENTICATED | GECTI |
| TC-28 | SEN-03 | Ayni islem anahtariyla FARKLI icerik reddedilir; ayni icerik duplicate doner | ilk ok; farkli icerik E_KEY_REUSED; ayni icerik duplicate=true; stok yalniz +3 | ok; E_KEY_REUSED; duplicate=True; stok 72->75 | GECTI |
| TC-29 | SEN-05 | Deterministik kilit testi: harici islem satiri kilitleyip stoku 10->3 yaparken B (8 cikis) beklemeli ve GUNCEL stogu gormeli | B >= 1.3 sn bekler; E_INSUFFICIENT_STOCK (Mevcut: 3); stok 3 kalir (A'nin degisikligi ezilmez) | bekleme=1.50 sn; E_INSUFFICIENT_STOCK; stok=3 | GECTI |
| TC-31 | SEN-13 | Kullanici yonetimi yalniz yonetici: personel/sorumlu reddedilir; yonetici etkinlestirip depo atar; kendini kilitleyemez; rol istemciden degistirilemez | E_FORBIDDEN_ROLE x2; E_SELF_LOCKOUT; etkinlestirme oncesi E_UNAUTHENTICATED, sonrasi ok; rol degisikligi engellenir; bilinmeyen kullanici E_USER_NOT_FOUND | E_FORBIDDEN_ROLE; E_FORBIDDEN_ROLE; E_SELF_LOCKOUT; once=E_UNAUTHENTICATED, sonra=ok; rol_engel=True; E_USER_NOT_FOUND | GECTI |
| TC-30 | Veri tutarliligi | TC-28/29 sonrasi stok = hareket defteri toplami | uyumsuz=0 | uyumsuz=0 | GECTI |
