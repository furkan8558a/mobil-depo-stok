#!/usr/bin/env python3
"""Istemdeki 22 test senaryosunu, calistirilmis testlerle eslestirir. Durum: referans verilen TUM testler gecmisse 'Basarili (otomatik)';
elle belirtilen kapsam siniri varsa 'Kismen'. Test sonuclari json dosyalarindan okunur; elle yazilmaz."""
import json, os
H = os.path.dirname(os.path.abspath(__file__))
res = {}
for f in ("results.json", "seed_results.json", "api_results.json", "persistence_results.json"):
    for r in json.load(open(os.path.join(H, f), encoding="utf-8")): res[r["id"]] = r["passed"]
M = [
 (1, "Personel giris yapabiliyor mu?", "Personel hesabi gecerli kimlikle oturum acar ve rolune uygun panel yetkisini alir", ["SD-02", "API-02", "TC-19"], "Supabase Auth (GoTrue) bu ortamda yok: yetki katmani (JWT ile personel rolu, aktif hesap) test edildi; GERCEK e-posta/sifre girisi canlida denenmeli"),
 (2, "Sorumlu giris yapabiliyor mu?", "Sorumlu hesabi giris yapar; sayim/iptal yetkisi calisir", ["SD-02", "API-11", "TC-18"], "Ayni sinir: gercek giris canlida denenmeli"),
 (3, "Yonetici giris yapabiliyor mu?", "Yonetici hesabi giris yapar; tum stok ve hareketleri okur", ["SD-02", "SD-11", "API-15"], "Ayni sinir: gercek giris canlida denenmeli"),
 (4, "Personel yalnizca yetkili depoda islem yapabiliyor mu?", "Yetkisiz depoda islem reddedilir (E_FORBIDDEN_WAREHOUSE)", ["TC-10", "TC-15", "SD-10", "API-09"], ""),
 (5, "Urun arama dogru calisiyor mu?", "Kod, ad, barkodla arama; olmayan kod bos doner", ["API-01", "TC-14"], ""),
 (6, "Stok girisi stogu artiriyor mu?", "Giris sonrasi stok artar, hareket kullaniciyla kaydedilir", ["TC-01", "API-02"], ""),
 (7, "Stok cikisi stogu azaltiyor mu?", "Istem ornegi: Rulman 6204 A-01-02 60 adet, 10 cikis -> 50", ["TC-02", "SD-04"], ""),
 (8, "Yetersiz stoktan cikis engelleniyor mu?", "E_INSUFFICIENT_STOCK; stok ve hareket degismez", ["TC-03", "TC-25", "API-03"], ""),
 (9, "Negatif ve sifir miktarlar engelleniyor mu?", "0, negatif, bos, asiri buyuk miktar reddedilir", ["TC-13"], ""),
 (10, "Ayni islem iki kez gonderilince cift kayit olusmuyor mu?", "Ayni anahtar tek islem; farkli icerikle ayni anahtar reddedilir", ["TC-04", "TC-05", "TC-28", "API-04"], ""),
 (11, "Transfer baslatilinca kaynak stok azaliyor mu?", "Kaynaktan duser, durum 'yolda', toplam korunur", ["TC-08", "SD-06"], ""),
 (12, "Transfer teslim alininca hedef stok artiyor mu?", "Hedef artar, durum 'teslim alindi'; ikinci teslim stok eklemez", ["TC-08", "TC-09", "SD-07"], ""),
 (13, "Transfer iptal edilince kaynak stok iade ediliyor mu?", "Gerekceli iptal: kaynak rafa iade, durum 'iptal'", ["TC-11", "SD-07"], ""),
 (14, "Personel sayim duzeltmesi yapamiyor mu?", "E_FORBIDDEN_ROLE", ["TC-18", "SD-12"], ""),
 (15, "Sorumlu sayim duzeltmesi yapabiliyor mu?", "Gerekceyle fark duzeltilir; eski/yeni/fark/kullanici/tarih/gerekce saklanir", ["TC-18", "API-11", "SD-06"], ""),
 (16, "Yonetici stok hareketi olusturamiyor mu?", "Giris, cikis, transfer, sayim, iptal: E_FORBIDDEN_ROLE", ["SD-12", "API-15"], ""),
 (17, "Personel yalnizca kendi hareket gecmisini gorebiliyor mu?", "Personel yalniz kendi kullanicisini gorur; sorumlu/yonetici hepsini", ["SD-09", "API-17", "TC-23"], ""),
 (18, "Kritik stok uyarilari dogru calisiyor mu?", "Kritik urunler sorumlu/yoneticiye; personele degil", ["SD-05", "SD-16", "TC-23"], ""),
 (19, "24 saatten uzun transferler listeleniyor mu?", "Geciken transfer is_overdue ve uyari olarak gorunur", ["SD-06", "SD-16", "API-10"], ""),
 (20, "Uygulama kapatilip acildiginda veriler korunuyor mu?", "Veritabani sunucusu yeniden baslatildiktan sonra veri ayni", ["PT-01"], "Veritabani katmaninda test edildi; tarayicinin kapatilip acilmasi canlida denenmeli (veri sunucuda oldugu icin beklenen sonuc ayni)"),
 (21, "Mobil cihazlarda butun temel islemler yapilabiliyor mu?", "Mobil uyumlu arayuz", [], "YAPILMADI: gercek cihaz/tarayici ortami yok. Responsive tasarim derlendi ve HTML demoda gorulebilir; gercek telefon testi ekipce canlida yapilmali"),
 (22, "Yetkisiz API ve veritabani erisimleri engelleniyor mu?", "Dogrudan tablo yazma, rol yukseltme, anon, ic fonksiyon, urun tanimi yazma reddedilir", ["TC-20", "TC-21", "TC-22", "TC-27", "API-06", "API-07", "API-08", "API-12", "SD-15"], ""),
]
out = []
for n, name, exp, ids, lim in M:
    passed = [i for i in ids if res.get(i) is True]; failed = [i for i in ids if i in res and res[i] is False]; missing = [i for i in ids if i not in res]
    if failed or missing: st = "BASARISIZ/EKSIK TEST"
    elif not ids: st = "Yapilmadi"
    elif lim: st = "Kismen"
    else: st = "Basarili (otomatik)"
    out.append(dict(no=n, scenario=name, expected=exp, tests=ids, passed=passed, status=st, limit=lim))
json.dump(out, open(os.path.join(H, "test_matrix_22.json"), "w"), ensure_ascii=False, indent=2)
from collections import Counter; print(Counter(o["status"] for o in out)); print([o["no"] for o in out if o["status"] in ("BASARISIZ/EKSIK TEST",)])
