"use client";
import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { supabase } from "./supabase";

export type Profile = { id: string; full_name: string; role: "personel" | "sorumlu"; is_active: boolean; warehouseIds: string[] };
type Ctx = { loading: boolean; signedIn: boolean; profile: Profile | null; signOut: () => Promise<void> };
const AuthCtx = createContext<Ctx>({ loading: true, signedIn: false, profile: null, signOut: async () => {} });
export const useAuth = () => useContext(AuthCtx);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [signedIn, setSignedIn] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);

  async function load(userId: string | null) {
    if (!userId) { setSignedIn(false); setProfile(null); setLoading(false); return; }
    const [{ data: p }, { data: uw }] = await Promise.all([
      supabase.from("profiles").select("id, full_name, role, is_active").eq("id", userId).maybeSingle(),
      supabase.from("user_warehouses").select("warehouse_id").eq("user_id", userId),
    ]);
    setSignedIn(true);
    setProfile(p ? { ...(p as any), warehouseIds: (uw ?? []).map((x: any) => x.warehouse_id) } : null);
    setLoading(false);
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => load(data.session?.user.id ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => { load(s?.user.id ?? null); });
    return () => sub.subscription.unsubscribe();
  }, []);

  return (
    <AuthCtx.Provider value={{ loading, signedIn, profile, signOut: async () => { await supabase.auth.signOut(); } }}>
      {children}
    </AuthCtx.Provider>
  );
}
