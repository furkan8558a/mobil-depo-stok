"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useEffect, useState } from "react";
import { useAuth } from "@/lib/auth";
import { configured } from "@/lib/supabase";
import Icon from "@/components/Icon";

const TABS = [
  { href: "/", label: "Ana ekran", icon: "home" },
  { href: "/stock", label: "Stok", icon: "box" },
  { href: "/transfers", label: "Transfer", icon: "swap" },
  { href: "/history", label: "Geçmiş", icon: "clock" },
];

export default function Shell({ children, title }: { children: ReactNode; title: string }) {
  const { loading, signedIn, profile, signOut } = useAuth();
  const router = useRouter();
  const path = usePathname();
  const [online, setOnline] = useState(true);

  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener("online", on); window.addEventListener("offline", off);
    return () => { window.removeEventListener("online", on); window.removeEventListener("offline", off); };
  }, []);

  useEffect(() => { if (!loading && !signedIn && configured) router.replace("/login"); }, [loading, signedIn, router]);

  if (!configured) return <main className="page"><div className="notice err">Yapılandırma eksik: NEXT_PUBLIC_SUPABASE_URL ve NEXT_PUBLIC_SUPABASE_ANON_KEY ortam değişkenlerini tanımlayın (README).</div></main>;
  if (loading || !signedIn) return <main className="page"><p className="muted">Yükleniyor…</p></main>;
  if (!profile || !profile.is_active) return <main className="page"><div className="notice warn">Hesabınız henüz etkinleştirilmedi. Depo sorumlusundan hesabınızı etkinleştirmesini ve deponuzu atamasını isteyin.</div><button className="btn ghost" onClick={signOut}>Çıkış yap</button></main>;

  return (
    <>
      <header className="top">
        <div>
          <strong>{title}</strong>
          <div className="who">{profile.full_name || "Kullanıcı"} · {profile.role === "sorumlu" ? "Depo sorumlusu" : "Depo personeli"}</div>
        </div>
        <button className="btn small ghost" onClick={signOut}>Çıkış</button>
      </header>
      {!online && <div className="notice warn banner">İnternet bağlantısı yok. Stok işlemleri bağlantı gelene kadar gönderilemez.</div>}
      <main className="page">{children}</main>
      <nav className="tabs" aria-label="Ana gezinme">
        {TABS.map((t) => (
          <Link key={t.href} href={t.href} className={path === t.href ? "on" : ""} aria-current={path === t.href ? "page" : undefined}><Icon name={t.icon} />{t.label}</Link>
        ))}
      </nav>
    </>
  );
}
