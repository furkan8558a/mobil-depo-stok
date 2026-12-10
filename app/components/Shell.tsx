"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useEffect, useState } from "react";
import { useAuth, ROLE_LABEL, Role } from "@/lib/auth";
import { configured, supabase } from "@/lib/supabase";
import Icon from "@/components/Icon";

type Item = { href: string; label: string; icon: string; roles: Role[] };
const ALL: Role[] = ["personel", "sorumlu", "satin_alma", "yonetici"];
const NAV: Item[] = [
  { href: "/", label: "Panel", icon: "home", roles: ALL },
  { href: "/stock", label: "Ürün ve Stok Sorgula", icon: "search", roles: ALL },
  { href: "/op/in", label: "Stok Girişi", icon: "in", roles: ["personel"] },
  { href: "/op/out", label: "Stok Çıkışı", icon: "out", roles: ["personel"] },
  { href: "/transfers", label: "Depolar Arası Transfer", icon: "swap", roles: ["personel", "sorumlu", "yonetici"] },
  { href: "/purchases", label: "Satın Alma ve Siparişler", icon: "cart", roles: ALL },
  { href: "/suppliers", label: "Tedarikçiler", icon: "truck", roles: ["satin_alma", "sorumlu", "yonetici"] },
  { href: "/count", label: "Sayım ve Düzeltme", icon: "count", roles: ["sorumlu"] },
  { href: "/history", label: "Hareket Geçmişi", icon: "clock", roles: ["personel", "sorumlu", "yonetici"] },
  { href: "/alerts", label: "Uyarılar", icon: "alert", roles: ["sorumlu", "satin_alma", "yonetici"] },
  { href: "/reports", label: "Raporlar", icon: "report", roles: ["yonetici"] },
  { href: "/users", label: "Kullanıcı Yönetimi", icon: "users", roles: ["yonetici"] },
  { href: "/account", label: "Hesabım", icon: "users", roles: ALL },
];

// Bilgi girilen ekranlarda "● Zorunlu alan" açıklaması gösterilir
const FORM_PATHS = ["/op", "/transfers/new", "/purchases/new", "/count", "/users", "/suppliers"];

export default function Shell({ children, title, roles }: { children: ReactNode; title: string; roles?: Role[] }) {
  const { loading, signedIn, profile, signOut } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const [online, setOnline] = useState(true);
  const [open, setOpen] = useState(false);
  const [alerts, setAlerts] = useState(0);

  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);
  useEffect(() => { if (!loading && !signedIn && configured) router.replace("/login"); }, [loading, signedIn, router]);
  useEffect(() => { setOpen(false); }, [path]);
  useEffect(() => {
    if (!profile) return;
    supabase.from("v_alerts").select("kind", { count: "exact", head: true }).then(({ count }) => setAlerts(count ?? 0));
  }, [profile, path]);

  if (!configured) return <main className="page"><div className="notice err">Yapılandırma eksik: NEXT_PUBLIC_SUPABASE_URL ve NEXT_PUBLIC_SUPABASE_ANON_KEY ortam değişkenlerini tanımlayın (README).</div></main>;
  if (loading || !signedIn || !profile) return <main className="page"><p className="muted">Yükleniyor…</p></main>;

  const items = NAV.filter((n) => n.roles.includes(profile.role));
  const allowed = !roles || roles.includes(profile.role);
  const alertHref = profile.role === "personel" ? "/transfers" : "/alerts";

  return (
    <>
      <aside className={"side" + (open ? " open" : "")} aria-label="Ana menü">
        <div className="brand"><span className="logo"><Icon name="box" /></span>SwiftStock</div>
        <nav className="nav">
          {items.map((n) => (
            <Link key={n.href} href={n.href} className={(n.href === "/" ? path === "/" : path === n.href || path.startsWith(n.href + "/")) ? "on" : ""} aria-current={path === n.href ? "page" : undefined}>
              <Icon name={n.icon} />{n.label}{n.href === "/alerts" && alerts > 0 && <span className="badge">{alerts}</span>}
            </Link>
          ))}
        </nav>
        <div className="sidefoot">{profile.full_name}<br />{ROLE_LABEL[profile.role]}</div>
      </aside>
      <div className={"scrim" + (open ? " open" : "")} onClick={() => setOpen(false)} />
      <div className="main">
        <header className="top">
          <button className="iconbtn menubtn" onClick={() => setOpen(true)} aria-label="Menüyü aç"><Icon name="menu" /></button>
          {path !== "/" && <button className="iconbtn" onClick={() => (window.history.length > 1 ? router.back() : router.push("/"))} aria-label="Geri"><Icon name="back" />Geri</button>}
          <h1>{title}</h1>
          <Link href={alertHref} className="iconbtn" aria-label={`Bildirimler (${alerts})`}><Icon name="bell" />{alerts > 0 && <span className="dot">{alerts}</span>}</Link>
          <Link href="/account" className="chip" aria-label="Hesabım" title="Hesabım"><b>{profile.full_name}</b><small>{ROLE_LABEL[profile.role]}</small></Link>
          <button className="iconbtn" onClick={signOut} aria-label="Çıkış yap"><Icon name="logout" /></button>
        </header>
        {!online && <div className="notice warn banner">İnternet bağlantısı yok. Stok işlemleri bağlantı gelene kadar gönderilemez.</div>}
        <main className="page">{allowed && FORM_PATHS.some((f) => path === f || path.startsWith(f + "/")) && <p className="reqnote"><span className="req" aria-hidden="true" />Zorunlu alan</p>}{allowed ? children : <div className="notice err">Bu sayfaya erişim yetkiniz yok. Rolünüz: {ROLE_LABEL[profile.role]}.</div>}</main>
      </div>
    </>
  );
}
