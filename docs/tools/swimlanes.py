#!/usr/bin/env python3
"""Kulvarli (swimlane) diyagramlar: 5.2 Is Akis Diyagrami ve 5.3 Surec Akis Diyagramlari (Stok Cikisi, Transfer)."""
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, Polygon, Rectangle, Ellipse

plt.rcParams["font.family"] = "DejaVu Sans"
import os
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "diagrams") + os.sep

C = dict(ink="#1b2430", lane_a="#f4f6f8", lane_b="#e9edf1", step="#ffffff", dec="#fff3d6", err="#fbe9e7",
         ok="#e3f4ec", rec="#e6eefc", edge="#2c3a4b", alt="#b3261e", title="#1b2430")


class Swim:
    def __init__(self, title, lanes, ncols, subrows=2, colw=2.5, laneh=2.7, fig_w=None):
        self.title, self.lanes, self.ncols, self.sub = title, lanes, ncols, subrows
        self.colw, self.laneh, self.left = colw, laneh, 1.55
        self.W = self.left + ncols * colw + 0.3
        self.H = len(lanes) * laneh + 1.0
        self.fig, self.ax = plt.subplots(figsize=(self.W * 0.72, self.H * 0.72))
        self.ax.set_xlim(0, self.W); self.ax.set_ylim(0, self.H); self.ax.axis("off")
        self.nodes = {}
        for i, name in enumerate(lanes):
            y0 = self.H - 0.8 - (i + 1) * laneh
            self.ax.add_patch(Rectangle((0.05, y0), self.W - 0.1, laneh, fc=C["lane_a"] if i % 2 == 0 else C["lane_b"], ec=C["ink"], lw=1))
            self.ax.add_patch(Rectangle((0.05, y0), 1.35, laneh, fc=C["ink"], ec=C["ink"]))
            self.ax.text(0.72, y0 + laneh / 2, name, color="white", ha="center", va="center", fontsize=9, fontweight="bold", rotation=90, linespacing=1.2)
        self.ax.text(self.W / 2, self.H - 0.35, title, ha="center", va="center", fontsize=14, fontweight="bold", color=C["title"])

    def pos(self, col, lane, sub=0):
        y0 = self.H - 0.8 - (lane + 1) * self.laneh
        step = self.laneh / self.sub
        return self.left + col * self.colw + self.colw / 2 - 0.05, y0 + self.laneh - step * (sub + 0.5)

    def node(self, nid, col, lane, sub, text, kind="step", w=2.2, h=1.0):
        x, y = self.pos(col, lane, sub)
        fc = {"step": C["step"], "dec": C["dec"], "err": C["err"], "ok": C["ok"], "rec": C["rec"], "term": C["ok"]}[kind]
        if kind == "dec":
            w, h = 2.35, 1.4
            self.ax.add_patch(Polygon([[x - w / 2, y], [x, y + h / 2], [x + w / 2, y], [x, y - h / 2]], fc=fc, ec=C["ink"], lw=1.2))
            fs = 6.8
        elif kind == "term":
            self.ax.add_patch(Ellipse((x, y), w, h * 0.85, fc=fc, ec=C["ink"], lw=1.2)); fs = 7.5
        elif kind == "rec":   # belge / kayit
            self.ax.add_patch(Polygon([[x - w / 2, y + h / 2], [x + w / 2, y + h / 2], [x + w / 2, y - h / 2 + 0.12], [x + w / 4, y - h / 2 - 0.02],
                                       [x - w / 4, y - h / 2 + 0.2], [x - w / 2, y - h / 2 + 0.08]], fc=fc, ec=C["ink"], lw=1.2)); fs = 7.2
        else:
            self.ax.add_patch(FancyBboxPatch((x - w / 2, y - h / 2), w, h, boxstyle="round,pad=0.02,rounding_size=0.12", fc=fc, ec=C["alt"] if kind == "err" else C["ink"], lw=1.2))
            fs = 7.0
        self.ax.text(x, y, text, ha="center", va="center", fontsize=fs, color=C["ink"], linespacing=1.15)
        self.nodes[nid] = (x, y, w, h, kind)

    def _anchor(self, nid, side):
        x, y, w, h, k = self.nodes[nid]
        return {"r": (x + w / 2, y), "l": (x - w / 2, y), "t": (x, y + h / 2), "b": (x, y - h / 2)}[side]

    def edge(self, a, b, sa="r", sb="l", label=None, via=None, alt=False, dashed=False, lpos=0.5, loff=(0, 0.13)):
        p = [self._anchor(a, sa)] + (via or []) + [self._anchor(b, sb)]
        xs, ys = [q[0] for q in p], [q[1] for q in p]
        col = C["alt"] if alt else C["edge"]
        self.ax.plot(xs[:-1], ys[:-1], color=col, lw=1.3, ls="--" if dashed else "-", solid_capstyle="round")
        self.ax.annotate("", xy=p[-1], xytext=p[-2], arrowprops=dict(arrowstyle="-|>", color=col, lw=1.3, shrinkA=0, shrinkB=0))
        if label:
            i = max(0, min(len(p) - 2, int(lpos * (len(p) - 1))))
            mx, my = (p[i][0] + p[i + 1][0]) / 2 + loff[0], (p[i][1] + p[i + 1][1]) / 2 + loff[1]
            self.ax.text(mx, my, label, fontsize=6.8, color=col, ha="center", va="bottom", fontweight="bold",
                         bbox=dict(fc="white", ec="none", pad=0.6, alpha=0.9))

    def save(self, name):
        self.fig.savefig(OUT + name, dpi=170, bbox_inches="tight", facecolor="white")
        plt.close(self.fig)


# ------------------------------------------------------------------ 5.2 Is Akis Diyagrami
def workflow():
    s = Swim("Şekil 5.2 – İş Akış Diyagramı: Stok Hareketi (ana akış + kritik alternatif/kötü durumlar)",
             ["Depo Personeli", "Sistem\n(Uygulama +\nVeritabanı)", "Depo Sorumlusu"], 10, laneh=3.1)
    n = s.node; N = s.nodes; E = s.edge
    n("start", 0, 0, 0, "Başla", "term", w=1.2, h=0.8)
    n("login", 1, 0, 0, "1. Giriş yap\n(e-posta / şifre)")
    n("auth", 1, 1, 0, "Kimlik ve rol\ngeçerli mi?", "dec")
    n("autherr", 1, 1, 1, "Oturum hatası\n[SEN-12]\n→ yeniden giriş", "err")
    n("wh", 2, 0, 0, "2. Yetkili depo/\nrafı seç")
    n("search", 3, 0, 0, "3. Ürün kodu/adı\nile ara")
    n("found", 3, 1, 0, "Ürün bulundu\nve aktif mi?", "dec")
    n("fix", 3, 1, 1, "Bulunamadı mesajı\n[SEN-01] → kodu\ndüzelt, yeniden ara", "err")
    n("type", 4, 0, 0, "4. İşlem türü seç:\ngiriş/çıkış/transfer")
    n("qty", 5, 0, 0, "5. Miktar, birim ve\naçıklama gir")
    n("conf", 6, 0, 0, "6. Özeti kontrol et\nve onayla")
    n("net", 6, 0, 1, "Yanıt gelmezse aynı\nişlemi yeniden gönder\n(çift kayıt yok) [SEN-03/04]", "err", w=2.3)
    n("rules", 7, 1, 0, "Kurallar uygun mu?\nyetki, birim, miktar,\nstok yeterli", "dec")
    n("reject", 6, 1, 1, "Engelle + net mesaj\n[SEN-02, 06, 10, 11]\n→ düzeltip tekrar", "err", w=2.2)
    n("write", 8, 1, 0, "Stoku güncelle ve\nhareketi kaydet\n(tek işlemde)")
    n("rec", 9, 1, 1, "KAYIT: stok hareketi\n(kim, ne zaman,\nne kadar)", "rec", w=2.0, h=1.05)
    n("res", 9, 0, 0, "7. Sonucu gör:\nyeni stok miktarı", "ok")
    n("recv", 8, 0, 1, "Transfer ise hedef\ndepoda 'Teslim al'\n[SEN-08]", "step")
    n("count", 7, 2, 0, "Sayım farkında\ngerekçeyle düzeltme\n[SEN-07, SEN-09]")
    n("cancel", 8, 2, 0, "Teslim alınmayan\ntransferi iptal eder\n[SEN-08]")
    n("mon", 9, 2, 0, "Geçmiş, kritik stok\nve geciken transferi\nizler")
    E("start", "login"); E("login", "auth", "b", "t")
    E("auth", "wh", "r", "b", label="evet", via=[(N["wh"][0], N["auth"][1])])
    E("auth", "autherr", "b", "t", label="hayır", alt=True)
    E("wh", "search"); E("search", "found", "b", "t")
    E("found", "type", "r", "b", label="evet", via=[(N["type"][0], N["found"][1])])
    E("found", "fix", "b", "t", label="hayır", alt=True)
    E("type", "qty"); E("qty", "conf")
    E("conf", "rules", "r", "t", via=[(N["rules"][0], N["conf"][1])], label="gönder", loff=(0.2, 0.1))
    E("conf", "net", "b", "t", dashed=True, alt=True, label="yanıt yok")
    E("rules", "reject", "b", "r", alt=True, label="hayır", via=[(N["rules"][0], N["reject"][1])], lpos=0.0, loff=(0.3, 0.0))
    E("reject", "qty", "l", "b", alt=True, via=[(N["qty"][0], N["reject"][1])])
    E("rules", "write", label="evet"); E("write", "res", "r", "b", via=[(N["res"][0], N["write"][1])])
    E("write", "rec", "b", "t", dashed=True, via=[(N["write"][0], N["rec"][1] + 0.9), (N["rec"][0], N["rec"][1] + 0.9)])
    ymid = (N["write"][1] + N["reject"][1]) / 2 - 0.05
    E("count", "write", "t", "b", dashed=True, label="RPC", via=[(N["count"][0], ymid), (N["write"][0] - 0.0, ymid)], lpos=0.0, loff=(0.4, 0.0))
    E("cancel", "write", "t", "b", dashed=True, label="iade")
    E("rec", "mon", "b", "t", dashed=True)
    E("write", "recv", "t", "b", dashed=True, label="transfer", loff=(0.45, 0.0))
    s.ax.text(s.W - 0.2, 0.15, "Kesikli çizgi: kayıt / yardımcı akış   ·   Kırmızı: alternatif veya kötü durum   ·   [SEN-xx]: Bölüm 3 senaryo numarası",
              ha="right", fontsize=7, color=C["ink"])
    s.save("sekil_5_2_is_akis.png")


# ------------------------------------------------------------------ 5.3 Surec Akis: Stok Cikisi
def process_out():
    s = Swim("Şekil 5.3a – Süreç Akış Diyagramı (kulvarlı): Stok Çıkışı – uçtan uca",
             ["Depo Personeli", "Mobil Uygulama", "Veritabanı\n(rpc_stock_out)", "Depo Sorumlusu"], 11, laneh=2.45)
    n = s.node
    n("trg", 0, 0, 0, "TETİKLEYİCİ:\nüretim/sevkiyat\nmalzeme talebi", "term", w=2.0, h=1.15)
    n("p1", 1, 0, 0, "Raf + ürün seç,\nmiktar ve birim gir")
    n("p2", 4, 0, 0, "Özet ekranında\nraf/ürün/miktarı\ndoğrular, onaylar")
    n("a1", 2, 1, 0, "İstemci kontrolü:\nmiktar > 0, adet\ntam sayı mı?", "dec")
    n("a1e", 2, 1, 1, "Alanda hata\nmesajı göster", "err", w=1.6)
    n("a2", 3, 1, 0, "İşlem anahtarı\n(UUID) üret")
    n("a3", 5, 1, 0, "RPC çağır\n(15 sn zaman aşımı)")
    n("d1", 6, 2, 0, "Oturum, rol ve\ndepo yetkisi\nvar mı?", "dec")
    n("d1e", 6, 2, 1, "E_UNAUTHENTICATED /\nE_FORBIDDEN_\nWAREHOUSE", "err", w=1.8)
    n("d2", 7, 2, 0, "Anahtar daha\nönce işlendi\nmi?", "dec")
    n("d2y", 7, 2, 1, "Önceki sonucu\ndöndür (duplicate)\n[SEN-03]", "ok", w=1.8)
    n("d3", 8, 2, 0, "Birim ve miktar\ngeçerli mi? →\ntemel birime çevir", "dec")
    n("d3e", 8, 2, 1, "E_BAD_UNIT /\nE_BAD_QTY\n[SEN-10,11]", "err", w=1.6)
    n("d4", 9, 2, 0, "Stok satırını\nkilitle; stok\nyeterli mi?", "dec")
    n("d4e", 9, 2, 1, "E_INSUFFICIENT_\nSTOCK [SEN-02,05]", "err", w=1.8)
    n("d5", 10, 2, 0, "Stoku düş ve\nhareketi yaz\n(tek işlem)")
    n("rec", 10, 3, 0, "KAYIT: Stok hareket\nkaydı (tip=çıkış,\nkullanıcı, zaman)", "rec", w=1.9, h=1.05)
    n("res", 3, 1, 1, "Sonuç mesajı:\n'Kaydedildi, yeni stok…'\n→ malzemeyi teslim et", "ok", w=2.2)
    n("neterr", 5, 0, 1, "Yanıt gelmedi:\naynı anahtarla\ntekrar gönder [SEN-04]", "err", w=1.8)
    n("crit", 8, 3, 0, "Toplam stok ≤ kritik\nseviye ise uyarı\ngörür → tedarik talebi", "step", w=1.9)
    s.edge("trg", "p1"); s.edge("p1", "a1", "r", "t", via=[(s.nodes["a1"][0], s.nodes["p1"][1])])
    s.edge("a1", "a1e", "b", "t", alt=True, label="hayır")
    s.edge("a1e", "p1", "l", "b", alt=True, via=[(s.nodes["p1"][0], s.nodes["a1e"][1])])
    s.edge("a1", "a2", label="evet")
    s.edge("a2", "p2", "t", "l", via=[(s.nodes["a2"][0], s.nodes["p2"][1])], label="özet", lpos=0.0, loff=(0.0, 0.0))
    s.edge("p2", "a3", "b", "l", via=[(s.nodes["p2"][0], s.nodes["a3"][1])], label="onay", loff=(0.2, 0.0))
    s.edge("a3", "neterr", "t", "b", dashed=True, alt=True, label="zaman aşımı", loff=(0.5, 0.0))
    s.edge("a3", "d1", "r", "t", via=[(s.nodes["d1"][0], s.nodes["a3"][1])])
    s.edge("d1", "d1e", "b", "t", alt=True, label="hayır"); s.edge("d1", "d2", label="evet")
    s.edge("d2", "d2y", "b", "t", label="evet"); s.edge("d2", "d3", label="hayır")
    s.edge("d3", "d3e", "b", "t", alt=True, label="hayır"); s.edge("d3", "d4", label="evet")
    s.edge("d4", "d4e", "b", "t", alt=True, label="hayır"); s.edge("d4", "d5", label="evet")
    s.edge("d5", "rec", "b", "t", dashed=True)
    s.edge("d5", "res", "t", "r", via=[(s.nodes["d5"][0], s.nodes["res"][1])], label="başarılı", lpos=0.5, loff=(0, 0.05))
    s.edge("d1e", "neterr", "l", "r", alt=True, dashed=True, via=[(s.nodes["d1e"][0] - 1.2, s.nodes["d1e"][1]), (s.nodes["neterr"][0] + 1.2, s.nodes["d1e"][1]), (s.nodes["neterr"][0] + 1.2, s.nodes["neterr"][1])]) if False else None
    s.edge("rec", "crit", "l", "r", dashed=True)
    s.ax.text(s.W - 0.2, 0.15, "Kesikli: kayıt oluşumu / bilgi akışı   ·   Kırmızı: hata/alternatif yol   ·   Kayıt: kalıcı, değiştirilemez (append-only)",
              ha="right", fontsize=7, color=C["ink"])
    s.save("sekil_5_3a_surec_stok_cikisi.png")


# ------------------------------------------------------------------ 5.3 Surec Akis: Transfer
def process_transfer():
    s = Swim("Şekil 5.3b – Süreç Akış Diyagramı (kulvarlı): Depo Transferi – iki aşamalı (yolda → teslim alındı / iptal)",
             ["Kaynak Depo\nPersoneli", "Sistem\n(Veritabanı)", "Hedef Depo\nPersoneli", "Depo Sorumlusu"], 9, laneh=2.45)
    n = s.node
    n("t0", 0, 0, 0, "TETİKLEYİCİ:\ndepolar arası\nmalzeme ihtiyacı", "term", w=2.0, h=1.15)
    n("t1", 1, 0, 0, "Kaynak raf, hedef raf,\nürün, miktar, birim\ngir ve onayla")
    n("s1", 2, 1, 0, "Yetki, birim, miktar,\nkaynak ≠ hedef,\nstok yeterli mi?", "dec")
    n("s1e", 2, 1, 1, "Engelle + mesaj\n[SEN-02,06,10]", "err", w=1.6)
    n("s2", 3, 1, 0, "Kaynaktan DÜŞ,\ntransfer = 'yolda'\n(tek işlem)")
    n("r1", 3, 3, 0, "KAYIT: Transfer +\nhareket (transfer_\nçıkış)", "rec", w=1.8, h=1.0)
    n("h1", 4, 2, 0, "Fiziksel teslimi\nalır, uygulamada\n'Teslim al'a basar", "step", w=1.8)
    n("s3", 5, 1, 0, "Hedef depo\nyetkisi var mı?\ndurum 'yolda' mı?", "dec")
    n("s3e", 5, 1, 1, "E_FORBIDDEN_WAREHOUSE\n/ zaten teslim\nalındı (idempotent)\n[SEN-03,06]", "err", w=2.5, h=1.15)
    n("s4", 6, 1, 0, "Hedef rafa EKLE,\ndurum = 'teslim\nalındı'")
    n("ok", 7, 2, 0, "Teslim onayı:\nyeni hedef stoğu", "ok", w=1.6)
    n("late", 4, 3, 0, "24 sa+ 'yolda' ise\ngeciken transfer\nuyarısı görür\n[SEN-08]", "step", w=1.8)
    n("c1", 5, 3, 0, "Gerekçe yazıp\nİPTAL eder", "step", w=1.6)
    n("s5", 6, 3, 0, "Kaynak rafa İADE\n(transfer_iade),\ndurum = 'iptal'", "ok", w=1.7)
    n("endok", 8, 2, 0, "Bitiş", "term", w=1.0, h=0.7)
    s.edge("t0", "t1"); s.edge("t1", "s1", "r", "t", via=[(s.nodes["s1"][0], s.nodes["t1"][1])])
    s.edge("s1", "s1e", "b", "t", alt=True, label="hayır"); s.edge("s1e", "t1", "l", "b", alt=True, via=[(s.nodes["t1"][0], s.nodes["s1e"][1])])
    s.edge("s1", "s2", label="evet"); s.edge("s2", "r1", "b", "t", dashed=True, via=[(s.nodes["s2"][0], s.nodes["r1"][1] + 0.9)]) if False else s.edge("s2", "r1", "b", "t", dashed=True)
    s.edge("s2", "h1", "r", "t", via=[(s.nodes["h1"][0], s.nodes["s2"][1])], label="yolda")
    s.edge("h1", "s3", "r", "l", via=[(s.nodes["h1"][0] + 1.25, s.nodes["h1"][1]), (s.nodes["h1"][0] + 1.25, s.nodes["s3"][1])])
    s.edge("s3", "s3e", "b", "t", alt=True, label="hayır")
    s.edge("s3", "s4", label="evet"); s.edge("s4", "ok", "r", "t", via=[(s.nodes["ok"][0], s.nodes["s4"][1])]); s.edge("ok", "endok")
    s.edge("late", "c1", dashed=True, label="teslim yok", loff=(0, 0.1)); s.edge("c1", "s5", dashed=True)
    s.edge("s5", "endok", "r", "b", dashed=True, via=[(s.nodes["endok"][0], s.nodes["s5"][1])])
    s.ax.text(s.W - 0.2, 0.15, "Ürün 'yolda' iken ne kaynakta ne hedefte sayılır; toplam stok korunur (kaynak + hedef + yolda = sabit).",
              ha="right", fontsize=7, color=C["ink"])
    s.save("sekil_5_3b_surec_transfer.png")


if __name__ == "__main__":
    workflow(); process_out(); process_transfer(); print("ok")
