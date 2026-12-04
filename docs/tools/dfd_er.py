#!/usr/bin/env python3
"""DFD (baglam, Seviye-0, Seviye-1) ve ER diyagramlari - Graphviz."""
import subprocess
import os
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "diagrams") + os.sep
FONT = 'fontname="DejaVu Sans"'

def render(name, dot):
    open(f"/tmp/{name}.dot", "w").write(dot)
    subprocess.run(["dot", "-Tpng", "-Gdpi=150", f"/tmp/{name}.dot", "-o", f"{OUT}{name}.png"], check=True)

def ent(i, label): return f'{i} [label="{label}", shape=box, style="filled,bold", fillcolor="#e6eefc", penwidth=2, {FONT}, fontsize=15];'
def proc(i, label, fc="#fff3d6"): return f'{i} [label="{label}", shape=ellipse, style=filled, fillcolor="{fc}", {FONT}, fontsize=14, margin="0.12,0.08"];'
def store(i, code, label):
    return (f'{i} [shape=plaintext, {FONT}, fontsize=13, label=<<table border="0" cellborder="0" cellspacing="0" cellpadding="5">'
            f'<tr><td sides="TB" border="1" bgcolor="#e3f4ec">{code}</td><td sides="TB" border="1" bgcolor="#ffffff">{label}</td></tr></table>>];')
def flow(a, b, label, color="#2c3a4b", extra=""): return f'{a} -> {b} [label="{label}", color="{color}", fontcolor="{color}", {FONT}, fontsize=12 {extra}];'
G = 'digraph G { rankdir=LR; bgcolor=white; nodesep=0.5; ranksep=1.0; splines=true; edge [arrowsize=0.7];'

# ---------------- Baglam diyagrami
ctx = G + 'label="Şekil 5.4a – Bağlam Diyagramı (Seviye-0 öncesi)"; labelloc=t; fontsize=16; ' + FONT + ';\n' + "\n".join([
    ent("P", "Depo Personeli"), ent("S", "Depo Sorumlusu"), ent("Y", "Yönetici"), ent("A", "Kimlik Doğrulama\\nServisi (Supabase Auth)"),
    'SYS [label="0\\nMobil Depo ve\\nStok Takip Sistemi", shape=circle, style=filled, fillcolor="#fff3d6", penwidth=2.5, ' + FONT + ', fontsize=13, width=2.3];',
    flow("P", "SYS", "giriş bilgileri\\nürün arama sorgusu\\nstok giriş / çıkış talebi\\ntransfer başlatma\\ntransfer teslim alma"),
    flow("SYS", "P", "işlem sonucu / hata mesajı\\nstok ve raf bilgisi\\nyoldaki transfer listesi"),
    flow("S", "SYS", "sayım değeri + gerekçe\\ntransfer iptal gerekçesi\\nsorgu istekleri"),
    flow("Y", "SYS", "hesap oluşturma / pasife alma\\nrol ve depo yetkisi\\nrapor ve sorgu istekleri"),
    flow("SYS", "Y", "raporlar, tüm hareketler\\nkritik stok / geciken transfer uyarısı"),
    flow("SYS", "S", "kritik stok / geciken transfer uyarısı\\nhareket geçmişi\\nişlem sonucu"),
    flow("SYS", "A", "kimlik doğrulama isteği"),
    flow("A", "SYS", "oturum belirteci (JWT)"),
]) + "}"
render("sekil_5_4a_dfd_baglam", ctx)

# ---------------- Seviye-0
l0 = G.replace('rankdir=LR','rankdir=TB') + 'newrank=true; label="Şekil 5.4b – DFD Seviye-0: Ana Süreçler ve Veri Depoları"; labelloc=t; fontsize=16; ' + FONT + '; ranksep=1.6; nodesep=0.5;\n' + "\n".join([
    ent("P", "Depo Personeli"), ent("S", "Depo Sorumlusu"), ent("Y", "Yönetici"), ent("A", "Kimlik Doğrulama\\nServisi"),
    proc("p1", "1.0\\nOturum, yetki ve\\nkullanıcı yönetimi"), proc("p2", "2.0\\nÜrün ve stok\\nsorgulama"),
    proc("p3", "3.0\\nStok girişi"), proc("p4", "4.0\\nStok çıkışı"), proc("p5", "5.0\\nTransfer\\nyönetimi"),
    proc("p6", "6.0\\nSayım ve stok\\ndüzeltme"), proc("p7", "7.0\\nYönetici\\nraporları"), proc("p8", "8.0\\nGeçmiş ve\\nuyarı raporları"),
    store("d1", "D1", "Kullanıcı / Yetki"), store("d2", "D2", "Ürün / Birim"), store("d3", "D3", "Depo / Raf"),
    store("d4", "D4", "Stok"), store("d5", "D5", "Stok Hareketleri"), store("d6", "D6", "Transferler"), store("d7", "D7", "Sayım Kayıtları"),
    '{rank=same; P; S; Y; A}', '{rank=same; p1; p2; p7; p8}', '{rank=same; p3; p4; p5; p6}', 'p1 -> p3 [style=invis, weight=5]', 'p2 -> p4 [style=invis, weight=5]', 'p7 -> p5 [style=invis, weight=5]', 'p8 -> p6 [style=invis, weight=5]', '{rank=same; d1; d2; d3; d4; d5; d6; d7}',
    flow("d3", "p3", "raf durumu"), flow("d3", "p4", "raf durumu"), flow("d3", "p5", "raf durumu"),
    flow("P", "p1", "giriş bilgileri"), flow("p1", "A", "doğrulama isteği"), flow("A", "p1", "JWT"), flow("p1", "P", "oturum / hata"),
    flow("p1", "d1", "rol + depo yetkisi oku /\\nkullanıcı yetkisi yaz"), flow("Y", "p1", "hesap, rol ve\\ndepo yetkisi"),
    flow("P", "p2", "arama sorgusu"), flow("p2", "P", "ürün + stok + yolda"), flow("d2", "p2", "ürün bilgisi"), flow("d4", "p2", "miktar"),
    flow("P", "p3", "giriş talebi"), flow("p3", "d4", "stok artır"), flow("p3", "d5", "hareket kaydı"), flow("d2", "p3", "birim çevrimi"), flow("p3", "P", "sonuç"),
    flow("P", "p4", "çıkış talebi"), flow("p4", "d4", "stok azalt"), flow("p4", "d5", "hareket kaydı"), flow("d2", "p4", "birim çevrimi"), flow("p4", "P", "sonuç / hata"),
    flow("P", "p5", "transfer başlat /\\nteslim al"), flow("p5", "d6", "transfer durumu"), flow("p5", "d4", "kaynak düş /\\nhedef ekle"), flow("p5", "d5", "hareket kaydı"), flow("p5", "P", "sonuç"),
    flow("S", "p5", "transfer iptali + gerekçe"),
    flow("S", "p6", "sayım değeri + gerekçe"), flow("d4", "p6", "sistem stoğu"), flow("p6", "d4", "fark düzeltme"), flow("p6", "d7", "sayım kaydı"), flow("p6", "d5", "düzeltme hareketi"), flow("p6", "S", "sonuç"),
    flow("Y", "p7", "rapor isteği"), flow("d4", "p7", "stok"), flow("d5", "p7", "hareketler"), flow("p7", "Y", "raporlar"),
    flow("d5", "p8", "hareketler"), flow("d4", "p8", "toplam stok"), flow("d6", "p8", "yoldaki transferler"), flow("p8", "S", "uyarılar +\\ngeçmiş"), flow("p8", "Y", "uyarılar +\\ntüm geçmiş"), flow("p8", "P", "kendi geçmişi"),
]) + "}"
render("sekil_5_4b_dfd_seviye0", l0)

# ---------------- Seviye-1: 4.0 Stok cikisi
l1a = G.replace('rankdir=LR','rankdir=TB') + 'label="Şekil 5.4c – DFD Seviye-1: 4.0 Stok Çıkışı süreci"; labelloc=t; fontsize=16; ' + FONT + ';\n' + "\n".join([
    ent("P", "Depo Personeli"), ent("S", "Depo Sorumlusu"),
    proc("a1", "4.1\\nOturum, rol ve depo\\nyetkisini doğrula"), proc("a2", "4.2\\nTekrar gönderimi\\n(idempotency) denetle"),
    proc("a3", "4.3\\nBirim ve miktarı\\ndoğrula, temel birime çevir"), proc("a4", "4.4\\nStok satırını kilitle,\\nyeterliliği kontrol et"),
    proc("a5", "4.5\\nStoku düş ve\\nhareketi kaydet"),
    store("d1", "D1", "Kullanıcı / Yetki"), store("d3", "D3", "Depo / Raf"), store("d2", "D2", "Ürün / Birim"),
    store("d4", "D4", "Stok"), store("d5", "D5", "Stok Hareketleri"),
    flow("P", "a1", "çıkış talebi\\n(ürün, raf, miktar,\\nbirim, işlem anahtarı)"), flow("S", "a1", "çıkış talebi"),
    flow("d1", "a1", "rol, aktiflik, depo ataması"), flow("d3", "a1", "raf / depo durumu"),
    flow("a1", "a2", "yetkili talep"), flow("a2", "P", "önceki sonuç\\n(tekrar ise)", extra=', constraint=false'),
    flow("d5", "a2", "aynı anahtarlı kayıt var mı"),
    flow("a2", "a3", "yeni talep"), flow("d2", "a3", "birim / çarpan / kesir kuralı"),
    flow("a3", "a4", "temel birimde miktar"), flow("d4", "a4", "mevcut stok (kilitli)"),
    flow("a4", "a5", "stok yeterli"), flow("a5", "d4", "yeni stok"), flow("a5", "d5", "hareket kaydı"),
    flow("a5", "P", "başarı + yeni bakiye", extra=', constraint=false'),
    flow("a1", "P", "yetki hatası", "#b3261e", ', constraint=false'), flow("a3", "P", "birim/miktar hatası", "#b3261e", ', constraint=false'),
    flow("a4", "P", "yetersiz stok hatası", "#b3261e", ', constraint=false'),
]) + "}"
render("sekil_5_4c_dfd_seviye1_cikis", l1a)

# ---------------- Seviye-1: 5.0 Transfer
l1b = G.replace('rankdir=LR','rankdir=TB') + 'label="Şekil 5.4d – DFD Seviye-1: 5.0 Transfer yönetimi"; labelloc=t; fontsize=16; ' + FONT + ';\n' + "\n".join([
    ent("P1", "Kaynak Depo\\nPersoneli"), ent("P2", "Hedef Depo\\nPersoneli"), ent("S", "Depo Sorumlusu"),
    proc("t1", "5.1\\nTransfer talebini\\ndoğrula"), proc("t2", "5.2\\nKaynaktan düş,\\n'yolda' kaydı aç"),
    proc("t3", "5.3\\nTeslim almayı doğrula,\\nhedefe ekle"), proc("t4", "5.4\\nTransferi iptal et,\\nkaynağa iade et"),
    store("d1", "D1", "Kullanıcı / Yetki"), store("d2", "D2", "Ürün / Birim"), store("d4", "D4", "Stok"),
    store("d5", "D5", "Stok Hareketleri"), store("d6", "D6", "Transferler"),
    flow("P1", "t1", "transfer talebi"), flow("d1", "t1", "yetki"), flow("d2", "t1", "birim / çarpan"),
    flow("t1", "t2", "geçerli talep"), flow("t1", "P1", "hata mesajı", "#b3261e", ', constraint=false'),
    flow("d4", "t2", "kaynak stok"), flow("t2", "d4", "kaynak stok azalt"), flow("t2", "d6", "durum = yolda"), flow("t2", "d5", "transfer_çıkış"),
    flow("t2", "P1", "transfer başlatıldı", extra=', constraint=false'),
    flow("P2", "t3", "teslim al"), flow("d6", "t3", "transfer kaydı"), flow("d1", "t3", "hedef depo yetkisi"),
    flow("t3", "d4", "hedef stok artır"), flow("t3", "d6", "durum = teslim alındı"), flow("t3", "d5", "transfer_giriş"), flow("t3", "P2", "teslim onayı", extra=', constraint=false'),
    flow("S", "t4", "iptal + gerekçe"), flow("d6", "t4", "yolda kayıt"), flow("t4", "d4", "kaynak stok artır"),
    flow("t4", "d6", "durum = iptal"), flow("t4", "d5", "transfer_iade"),
]) + "}"
render("sekil_5_4d_dfd_seviye1_transfer", l1b)

# ---------------- ER
import html
def tbl(name, rows, color="#e6eefc"):
    rows = [(k, html.escape(c), html.escape(t), p) for k, c, t, p in rows]
    r = "".join(f'<tr><td align="left" port="{p}"><font color="{ "#b3261e" if k=="PK" else ("#17794f" if k=="FK" else "#4a5666")}"><b>{k or '&nbsp;&nbsp;'}</b></font></td><td align="left">{c}</td><td align="left"><font color="#4a5666">{t}</font></td></tr>' for k, c, t, p in rows)
    return (f'{name} [shape=plaintext, {FONT}, fontsize=9, label=<<table border="1" cellborder="0" cellspacing="0" cellpadding="3" bgcolor="white">'
            f'<tr><td colspan="3" bgcolor="{color}"><b>{name}</b></td></tr>{r}</table>>];')
rows = lambda *a: [(x[0], x[1], x[2], x[1]) for x in a]
er = 'digraph ER { rankdir=LR; bgcolor=white; nodesep=0.45; ranksep=1.1; splines=true; label="Şekil 5.5 – Veri Modeli (ER Diyagramı)"; labelloc=t; fontsize=16; ' + FONT + ';\nedge [arrowhead=crow, arrowtail=tee, dir=both, color="#2c3a4b", fontsize=8, ' + FONT + '];\n' + "\n".join([
    tbl("profiles", rows(("PK", "id", "uuid (auth.users)"), ("", "full_name", "text"), ("", "email", "text"), ("", "role", "personel | sorumlu | yonetici"), ("", "is_active", "bool")), "#fde7c8"),
    tbl("warehouses", rows(("PK", "id", "uuid"), ("", "code", "text, unique"), ("", "name", "text"), ("", "is_active", "bool"))),
    tbl("locations", rows(("PK", "id", "uuid"), ("FK", "warehouse_id", "→ warehouses"), ("", "code", "unique(depo, kod)"), ("", "is_active", "bool"))),
    tbl("user_warehouses", rows(("PK", "user_id", "→ profiles"), ("PK", "warehouse_id", "→ warehouses"))),
    tbl("products", rows(("PK", "id", "uuid"), ("", "sku", "text, unique, biçim kontrolü"), ("", "name", "text"), ("", "description", "text"), ("", "base_unit", "text"), ("", "allow_decimal", "bool"), ("", "critical_level", "numeric ≥ 0"), ("", "barcode", "unique"), ("", "is_active", "bool"))),
    tbl("product_units", rows(("PK", "product_id", "→ products"), ("PK", "unit", "text"), ("", "factor", "numeric > 0"))),
    tbl("stock", rows(("PK", "product_id", "→ products"), ("PK", "location_id", "→ locations"), ("", "quantity", "numeric ≥ 0 (CHECK)"), ("", "updated_at", "timestamptz")), "#e3f4ec"),
    tbl("transfers", rows(("PK", "id", "uuid"), ("", "transfer_no", "identity, benzersiz (TR-0001)"), ("FK", "product_id", "→ products"), ("FK", "from_location_id", "→ locations"), ("FK", "to_location_id", "→ locations"), ("", "quantity", "numeric > 0"), ("", "status", "yolda | teslim_alindi | iptal"), ("FK", "created_by", "→ profiles"), ("FK", "received_by", "→ profiles"), ("", "cancel_reason", "text")), "#e3f4ec"),
    tbl("stock_transactions", rows(("PK", "id", "uuid"), ("", "tx_type", "acilis|giris|cikis|transfer_*|sayim"), ("FK", "product_id", "→ products"), ("FK", "location_id", "→ locations"), ("", "delta", "numeric (işaretli)"), ("", "balance_after", "numeric ≥ 0"), ("FK", "transfer_id", "→ transfers"), ("FK", "user_id", "→ profiles"), ("", "idempotency_key", "unique(user_id, key)"), ("", "request_hash", "aynı anahtar, farklı içerik denetimi"), ("", "created_at", "timestamptz")), "#e3f4ec"),
    tbl("stock_counts", rows(("PK", "id", "uuid"), ("FK", "product_id", "→ products"), ("FK", "location_id", "→ locations"), ("", "system_qty / counted_qty / diff", "numeric"), ("", "reason", "text"), ("FK", "transaction_id", "→ stock_transactions"), ("FK", "user_id", "→ profiles")), "#e3f4ec"),
    'profiles -> user_warehouses [arrowhead=crow, arrowtail=tee];', 'warehouses -> user_warehouses;', 'warehouses -> locations;',
    'products -> product_units;', 'products -> stock;', 'locations -> stock;',
    'products -> transfers;', 'locations -> transfers [label="kaynak / hedef"];', 'profiles -> transfers;',
    'products -> stock_transactions;', 'locations -> stock_transactions;', 'profiles -> stock_transactions;', 'transfers -> stock_transactions;',
    'stock_transactions -> stock_counts;', 'products -> stock_counts;', 'locations -> stock_counts;', 'profiles -> stock_counts;',
]) + "}"
render("sekil_5_5_er", er)

# ---------------- Use Case
uc = 'digraph UC { rankdir=LR; bgcolor=white; nodesep=0.35; ranksep=1.6; splines=true; label="Şekil 5.7 – Kullanım Durumu (Use Case) Diyagramı: SwiftStock"; labelloc=t; fontsize=18; ' + FONT + ';\nedge [arrowhead=none, color="#2c3a4b"];\n'
def actor(i, lbl): return f'{i} [label="{lbl}", shape=box, style="filled,bold", fillcolor="#e8f0fe", penwidth=2, {FONT}, fontsize=14, width=1.6, height=0.8];'
def ucs(i, lbl): return f'{i} [label="{lbl}", shape=ellipse, style=filled, fillcolor="#ffffff", color="#1d4ed8", {FONT}, fontsize=12, margin="0.18,0.10"];'
U_ = [("u1","UC-01 Giriş yap"),("u2","UC-02 Ürün ara ve\\nstok / raf sorgula"),("u3","UC-03 Stok girişi yap"),("u4","UC-04 Stok çıkışı yap"),("u5","UC-05 Transfer başlat"),
      ("u6","UC-06 Transferi teslim al"),("u7","UC-07 Kendi hareket\\ngeçmişini gör"),("u8","UC-08 Sayım yap ve\\nfarkı gerekçeyle düzelt"),("u9","UC-09 Transferi gerekçeyle iptal et"),
      ("u10","UC-10 Tüm hareketleri\\nfiltreleyerek incele"),("u11","UC-11 Kritik stok ve\\ngeciken transfer uyarılarını izle"),("u12","UC-12 Panel ve raporları görüntüle"),
      ("u13","UC-13 Kullanıcı hesabı oluştur /\\npasife al"),("u14","UC-14 Rol ve depo yetkisi ata")]
uc += "\n".join([actor("PER","Depo Personeli"), actor("SOR","Depo Sorumlusu"), actor("YON","Yönetici"), actor("AUTH","Supabase Auth\\n(dış sistem)")])
uc += '\nsubgraph cluster_sys { label="SwiftStock Sistemi"; fontsize=14; style="rounded,dashed"; color="#8a95a3";\n' + "\n".join(ucs(i, l) for i, l in U_) + "\n}\n"
uc += "\n".join([f"PER -> {x};" for x in ("u1","u2","u3","u4","u5","u6","u7","u12")] + [f"SOR -> {x};" for x in ("u1","u2","u8","u9","u10","u11","u12")] + [f"YON -> {x};" for x in ("u1","u2","u10","u11","u12","u13","u14")] + ["u1 -> AUTH;", 'u3 -> u1 [style=dashed, arrowhead=open, label="«include»", fontsize=9];', 'u4 -> u1 [style=dashed, arrowhead=open, label="«include»", fontsize=9];'])
uc += "\n}"
render("sekil_5_7_use_case", uc)
print("ok")
