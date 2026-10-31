#!/usr/bin/env python3
"""Ekran tasarimlari (wireframe): uygulamanin gercek metin ve renkleriyle cizilir. Gercek ekran goruntusu DEGILDIR."""
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, Rectangle
plt.rcParams["font.family"] = "DejaVu Sans"
OUT = "/home/claude/proje/docs/diagrams/"
INK, PAPER, YEL, LINE = "#0f172a", "#f5f6fa", "#4f46e5", "#e2e8f0"
HEAD, SOFT = "#4338ca", "#eef2ff"
NOTE = {"ok": ("#ecfdf5", "#047857"), "err": ("#fef2f2", "#b91c1c"), "warn": ("#fffbeb", "#92400e")}
W, H = 4.0, 8.0

class Phone:
    def __init__(self, ax, title, tab=None, header=True):
        self.ax, self.y = ax, H - 0.35
        ax.set_xlim(0, W); ax.set_ylim(0, H); ax.axis("off")
        ax.add_patch(FancyBboxPatch((0.03, 0.03), W - 0.06, H - 0.06, boxstyle="round,pad=0,rounding_size=0.25", fc=PAPER, ec=INK, lw=2.5))
        if header:
            ax.add_patch(Rectangle((0.05, H - 0.95), W - 0.1, 0.75, fc=HEAD, ec=HEAD))
            ax.text(0.25, H - 0.57, title, color="white", fontsize=9.5, fontweight="bold", va="center")
            ax.text(W - 0.25, H - 0.57, "Çıkış", color="white", fontsize=7.5, ha="right", va="center")
            self.y = H - 1.2
        if tab is not None:
            ax.add_patch(Rectangle((0.05, 0.05), W - 0.1, 0.62, fc="white", ec=LINE))
            for i, t in enumerate(["Ana ekran", "Stok", "Transfer", "Geçmiş"]):
                x = 0.05 + (W - 0.1) * (i + 0.5) / 4
                ax.text(x, 0.36, t, ha="center", va="center", fontsize=7.2, fontweight="bold" if i == tab else "normal", color=HEAD if i == tab else "#475569")
                if i == tab: ax.add_patch(FancyBboxPatch((x - 0.46, 0.14), 0.92, 0.46, boxstyle="round,pad=0,rounding_size=0.18", fc=SOFT, ec="none", zorder=0))
    def gap(self, d=0.15): self.y -= d
    def h1(self, t): self.ax.text(0.25, self.y - 0.1, t, fontsize=11.5, fontweight="bold", color=INK, va="center"); self.y -= 0.4
    def text(self, t, size=7.8, bold=False, color=INK, dy=0.3):
        self.ax.text(0.25, self.y - 0.05, t, fontsize=size, fontweight="bold" if bold else "normal", color=color, va="center"); self.y -= dy
    def inp(self, label, value="", h=0.46):
        self.ax.text(0.25, self.y - 0.05, label, fontsize=7, fontweight="bold", color=INK, va="center"); self.y -= 0.25
        self.ax.add_patch(FancyBboxPatch((0.25, self.y - h), W - 0.5, h, boxstyle="round,pad=0,rounding_size=0.06", fc="white", ec=LINE, lw=1.3))
        self.ax.text(0.38, self.y - h / 2, value, fontsize=8, va="center", color=INK if value else "#8a95a3"); self.y -= h + 0.12
    def btn(self, label, kind="main", h=0.52):
        fc, tc, ec = {"main": (YEL, "white", YEL), "ghost": ("none", INK, "#6b7a90"), "danger": ("#b91c1c", "white", "#b91c1c")}[kind]
        self.ax.add_patch(FancyBboxPatch((0.25, self.y - h), W - 0.5, h, boxstyle="round,pad=0,rounding_size=0.06", fc=fc, ec=ec, lw=1.4))
        self.ax.text(W / 2, self.y - h / 2, label, ha="center", va="center", fontsize=8.5, fontweight="bold", color=tc); self.y -= h + 0.14
    def notice(self, t, kind, lines=2):
        bg, fg = NOTE[kind]; h = 0.22 + 0.2 * lines
        self.ax.add_patch(FancyBboxPatch((0.25, self.y - h), W - 0.5, h, boxstyle="round,pad=0,rounding_size=0.06", fc=bg, ec="none"))
        self.ax.text(0.38, self.y - h / 2, t, fontsize=7.1, color=fg, va="center", linespacing=1.3); self.y -= h + 0.14
    def card(self, lines, h=None, ec=LINE):
        h = h or 0.2 + 0.24 * len(lines)
        self.ax.add_patch(FancyBboxPatch((0.25, self.y - h), W - 0.5, h, boxstyle="round,pad=0,rounding_size=0.06", fc="white", ec=ec, lw=1.3))
        for i, (t, b, c) in enumerate(lines):
            self.ax.text(0.38, self.y - 0.2 - i * 0.24, t, fontsize=7.4, fontweight="bold" if b else "normal", color=c or INK, va="center")
        self.y -= h + 0.12
    def tiles(self, labels):
        for i in range(0, len(labels), 2):
            for j, l in enumerate(labels[i:i + 2]):
                x = 0.25 + j * ((W - 0.5) / 2 + 0.05)
                main = l[0] == "*"
                self.ax.add_patch(FancyBboxPatch((x, self.y - 0.75), (W - 0.5) / 2 - 0.05, 0.75, boxstyle="round,pad=0,rounding_size=0.06", fc=YEL if main else "white", ec=YEL if main else LINE, lw=1.3))
                self.ax.text(x + ((W - 0.5) / 2 - 0.05) / 2, self.y - 0.375, l.lstrip("*"), ha="center", va="center", fontsize=6.8, fontweight="bold", color="white" if main else INK)
            self.y -= 0.88

def sheet(name, title, screens, cols):
    fig, axes = plt.subplots(1, cols, figsize=(cols * 3.0, 6.8))
    for ax, (cap, fn) in zip(axes, screens):
        fn(ax); ax.set_title(cap, fontsize=9, fontweight="bold", color=INK, pad=6)
    fig.suptitle(title, fontsize=13, fontweight="bold", color=INK, y=0.99)
    fig.text(0.5, 0.005, "Ekran tasarımları (wireframe): uygulamanın gerçek arayüz metinleri, renkleri ve bileşenleriyle çizilmiştir; gerçek ekran görüntüsü değildir.", ha="center", fontsize=7.5, color="#4a5666")
    fig.tight_layout(rect=(0, 0.02, 1, 0.96)); fig.savefig(OUT + name, dpi=170, facecolor="white"); plt.close(fig)

# ---- Sayfa A
def login(ax):
    p = Phone(ax, "", header=False); p.y = H - 1.4; p.h1("Depo ve Stok Takip"); p.text("Hesabınızla giriş yapın.", color="#4a5666", dy=0.5)
    p.inp("E-posta", "personel@sirket.com"); p.inp("Şifre", "••••••••"); p.btn("Giriş yap")
def home(ax):
    p = Phone(ax, "Ana ekran", tab=0); p.text("Depo Sorumlusu (Demo) · Depo sorumlusu", 6.8, color="#4a5666"); p.h1("Hızlı işlem")
    p.tiles(["*Stok girişi", "*Stok çıkışı", "Transfer başlat", "Stok sorgula", "Sayım / düzeltme", "Yeni ürün kartı"])
    p.text("Uyarılar", 9.5, True); p.notice("2 transfer 24 saatten uzun süredir yolda.\nTransferlere git", "warn")
    p.card([("Kritik stok (1)", True, None), ("YAG-HID46  Hidrolik Yağ", False, None), ("Toplam 80 lt   kritik ≤ 100", False, "#b91c1c")])
def search(ax):
    p = Phone(ax, "Stok çıkışı", tab=0); p.h1("Stok çıkışı")
    p.ax.add_patch(FancyBboxPatch((0.25, p.y - 0.46), W - 0.5, 0.46, boxstyle="round,pad=0,rounding_size=0.06", fc="white", ec=LINE)); p.ax.text(0.38, p.y - 0.23, "Raf: ANA / A-01-02 – Rulman rafı   ▾", fontsize=7.6, va="center"); p.y -= 0.65
    p.inp("Ürün kodu veya adı", "rulman")
    for sku, nm in [("RLM-6204", "Rulman 6204 2RS")]:
        p.card([(sku, True, None), (nm, False, None)], h=0.7)
    p.notice("Bu kodla ürün bulunamadı. Kodu kontrol edin ya da\nürün adının bir kısmını yazın.   (örn. 'RLM-9999' için)", "warn")
def stockq(ax):
    p = Phone(ax, "Stok sorgula", tab=1); p.h1("Stok ve konum"); p.card([("RLM-6204 – Rulman 6204 2RS", True, None)], h=0.5)
    p.card([("Depo / raf", True, None), ("ANA / A-01-02                       65 adet", False, None), ("ANA / A-01-03                       12 adet", False, None),
            ("Toplam (rafta)                      77 adet", True, None)], h=1.4)
    p.notice("Yolda (transferde): 3 adet. Teslim alınana kadar raf\nstoğuna dahil değildir.", "warn")
    p.notice("Kritik seviye (40 adet) veya altında.", "err", lines=1)
sheet("sekil_5_6a_ekranlar_giris_arama_sorgu.png", "Şekil 5.6a – Ekran Tasarımları: Giriş, Ana Ekran, Ürün Arama, Stok Sorgu",
      [("1. Giriş", login), ("2. Ana ekran (sorumlu)", home), ("3. Ürün arama (+ bulunamadı uyarısı)", search), ("4. Ürün / stok bilgisi", stockq)], 4)

# ---- Sayfa B
def form(ax):
    p = Phone(ax, "Stok çıkışı", tab=0); p.h1("Stok çıkışı")
    p.ax.add_patch(FancyBboxPatch((0.25, p.y - 0.46), W - 0.5, 0.46, boxstyle="round,pad=0,rounding_size=0.06", fc="white", ec=LINE)); p.ax.text(0.38, p.y - 0.23, "ANA / A-01-02 – Rulman rafı   ▾", fontsize=7.6, va="center"); p.y -= 0.65
    p.ax.add_patch(FancyBboxPatch((0.25, p.y - 0.85), W - 0.5, 0.85, boxstyle="round,pad=0,rounding_size=0.06", fc="white", ec=INK, lw=1.8))
    p.ax.text(0.38, p.y - 0.25, "RLM-6204", fontsize=8, fontweight="bold", va="center"); p.ax.text(0.38, p.y - 0.5, "Rulman 6204 2RS", fontsize=7.6, va="center"); p.ax.text(0.38, p.y - 0.7, "Temel birim: adet", fontsize=6.8, color="#4a5666", va="center"); p.y -= 1.0
    p.ax.text(0.25, p.y - 0.05, "Miktar", fontsize=7, fontweight="bold", va="center"); p.y -= 0.25
    p.ax.add_patch(FancyBboxPatch((0.25, p.y - 0.46), 2.0, 0.46, boxstyle="round,pad=0,rounding_size=0.06", fc="white", ec=LINE)); p.ax.text(0.38, p.y - 0.23, "5", fontsize=9, va="center")
    p.ax.add_patch(FancyBboxPatch((2.4, p.y - 0.46), 1.35, 0.46, boxstyle="round,pad=0,rounding_size=0.06", fc="white", ec=LINE)); p.ax.text(2.5, p.y - 0.23, "adet   ▾", fontsize=8, va="center"); p.y -= 0.65
    p.inp("Açıklama (isteğe bağlı)", "Hat-3 bakım"); p.btn("Gözden geçir")
def confirm(ax):
    p = Phone(ax, "Stok çıkışı", tab=0); p.h1("Stok çıkışı"); p.text("Kaydetmeden önce kontrol edin", 8.5, True, dy=0.4)
    p.card([("Raf", False, "#4a5666"), ("ANA / A-01-02 – Rulman rafı", True, None), ("Ürün", False, "#4a5666"), ("RLM-6204 – Rulman 6204 2RS", True, None),
            ("Miktar", False, "#4a5666"), ("5 adet", True, None), ("Açıklama", False, "#4a5666"), ("Hat-3 bakım", False, None)], h=2.35)
    p.btn("Çıkışı kaydet"); p.btn("Geri dön ve düzelt", "ghost")
def err_stock(ax):
    p = Phone(ax, "Stok çıkışı", tab=0); p.h1("Stok çıkışı")
    p.notice("Yetersiz stok, işlem yapılmadı. Miktarı düşürün veya\nsayım yapın. Mevcut: 65, istenen: 99999.", "err")
    p.card([("RLM-6204 – Rulman 6204 2RS", True, None), ("Miktar: 99999 adet", False, "#b91c1c")], h=0.75, ec="#b91c1c")
    p.btn("Gözden geçir"); p.text("Stok ve hareket kaydı DEĞİŞMEZ.", 7, color="#4a5666")
def err_net(ax):
    p = Phone(ax, "Stok çıkışı", tab=0); p.h1("Stok çıkışı")
    p.notice("Bağlantı kesildi veya sunucu yanıt vermedi. İşlemin\nkaydedilip kaydedilmediği belirsiz. Aynı işlemi tekrar\ngöndermek güvenlidir; çift kayıt oluşmaz.", "warn", lines=3)
    p.card([("Özet (aynı işlem anahtarı korunur)", True, None), ("RLM-6204 · 5 adet · ANA/A-01-02", False, None)], h=0.75)
    p.btn("Çıkışı kaydet"); p.btn("Geri dön ve düzelt", "ghost")
def transfers(ax):
    p = Phone(ax, "Transferler", tab=2); p.h1("Yoldaki transferler"); p.notice("Teslim alındı; hedef raf stoğuna eklendi.", "ok", lines=1)
    p.card([("CIV-M8-30 – Cıvata M8x30", True, None), ("200 adet · ANA/A-01-01 → MAM/M-01-01", False, None), ("Başlatma: 27.10.2026 09:12", False, "#4a5666")], h=1.0)
    p.notice("24 saatten uzun süredir yolda. Hedef depoyla\ngörüşün veya iptal edin.", "warn"); p.btn("Teslim al"); p.btn("İptal et…", "ghost")
def history(ax):
    p = Phone(ax, "Hareket geçmişi", tab=3); p.h1("Hareket geçmişi"); p.text("Yalnızca kendi işlemleriniz listelenir.", 7, color="#4a5666")
    p.inp("", "Ürün koduna göre filtrele", h=0.4)
    for typ, d, sku, bal in [("Çıkış", "-5 adet", "RLM-6204", "bakiye 60"), ("Giriş", "+40 adet", "RLM-6204", "bakiye 65"), ("Transfer çıkışı", "-200 adet", "CIV-M8-30", "bakiye 1000")]:
        p.card([(f"{typ}                                   {d}", True, "#047857" if d[0] == "+" else "#b91c1c"), (sku, True, None), (f"ANA/A-01-02 · {bal} · Personel ANA", False, "#4a5666")], h=0.95)
sheet("sekil_5_6b_ekranlar_islem_hata_gecmis.png", "Şekil 5.6b – Ekran Tasarımları: İşlem Akışı, Hata/Uyarı Durumları, Transfer, Geçmiş",
      [("5. Çıkış formu", form), ("6. Onay (özet) ekranı", confirm), ("7. Hata: yetersiz stok", err_stock), ("8. Uyarı: bağlantı belirsiz", err_net), ("9. Transfer teslim / iptal", transfers), ("10. Hareket geçmişi", history)], 6)
print("ok")
