"use client";
import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { supabase } from "./supabase";

export type Role = "personel" | "sorumlu" | "satin_alma" | "yonetici";
export type Profile = { id: string; full_name: string; email: string | null; role: Role; is_active: boolean; department: string | null; warehouseIds: string[] };
type Ctx = { loading: boolean; signedIn: boolean; profile: Profile | null; inactive: boolean; mfaPending: boolean; signOut: () => Promise<void>; clearInactive: () => void; refresh: () => Promise<void> };
const AuthCtx = createContext<Ctx>({ loading: true, signedIn: false, profile: null, inactive: false, mfaPending: false, signOut: async () => {}, clearInactive: () => {}, refresh: async () => {} });
export const useAuth = () => useContext(AuthCtx);

export const ROLE_LABEL: Record<Role, string> = { personel: "Depo Personeli", sorumlu: "Depo Sorumlusu", satin_alma: "Satın Alma Personeli", yonetici: "Yönetici" };
// Kullanıcı adı girilirse e-postaya çevrilir (Supabase Auth e-posta ile çalışır)
export const LOGIN_DOMAIN = process.env.NEXT_PUBLIC_LOGIN_DOMAIN ?? "swiftstock.test";
export const toEmail = (v: string) => (v.includes("@") ? v.trim() : `${v.trim().toLowerCase()}@${LOGIN_DOMAIN}`);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [inactive, setInactive] = useState(false);
  const [mfaPending, setMfaPending] = useState(false);   // 2FA açık hesap: şifre doğru, doğrulama kodu bekleniyor

  async function load(userId: string | null) {
    if (!userId) { setSignedIn(false); setProfile(null); setMfaPending(false); setLoading(false); return; }
    // 2FA açıksa ve oturum henüz doğrulama kodu girilmemişse (aal1) uygulama açılmaz; veri erişimi ayrıca veritabanında da engellidir
    const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (aal && aal.nextLevel === "aal2" && aal.currentLevel !== "aal2") { setMfaPending(true); setSignedIn(false); setProfile(null); setLoading(false); return; }
    setMfaPending(false);
    const [{ data: p }, { data: uw }] = await Promise.all([
      supabase.from("profiles").select("id, full_name, email, role, is_active, department").eq("id", userId).maybeSingle(),
      supabase.from("user_warehouses").select("warehouse_id").eq("user_id", userId),
    ]);
    // Pasif hesap giriş yapamaz: oturum hemen kapatılır (gerçek engel zaten RLS/RPC düzeyindedir)
    if (!p || !(p as any).is_active) { setInactive(true); await supabase.auth.signOut(); setSignedIn(false); setProfile(null); setLoading(false); return; }
    setSignedIn(true);
    setProfile({ ...(p as any), warehouseIds: (uw ?? []).map((x: any) => x.warehouse_id) });
    setLoading(false);
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => load(data.session?.user.id ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { load(s?.user.id ?? null); });
    return () => sub.subscription.unsubscribe();
  }, []);

  return (
    <AuthCtx.Provider value={{ loading, signedIn, profile, inactive, mfaPending, clearInactive: () => setInactive(false),
      refresh: async () => { const { data } = await supabase.auth.getSession(); await load(data.session?.user.id ?? null); },
      signOut: async () => { await supabase.auth.signOut(); } }}>
      {children}
    </AuthCtx.Provider>
  );
}
