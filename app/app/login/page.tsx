"use client";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase, configured } from "@/lib/supabase";
import { useAuth, toEmail, ROLE_LABEL } from "@/lib/auth";
import Icon from "@/components/Icon";

export default function Login() {
  const router = useRouter();
  const { signedIn, inactive, clearInactive } = useAuth();
  const [role, setRole] = useState<string | null>(null);
  const [user, setUser] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (signedIn) router.replace("/"); }, [signedIn, router]);
  useEffect(() => { try { const m = sessionStorage.getItem("loginMsg"); if (m) { setMsg(m); sessionStorage.removeItem("loginMsg"); } } catch { /* yok say */ } }, []);

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null); clearInactive();
    const { data, error } = await supabase.auth.signInWithPassword({ email: toEmail(user), password });
    if (!error && data.user) {
      const { data: pr } = await supabase.from("profiles").select("role").eq("id", data.user.id).maybeSingle();
      if (pr && pr.role !== role) {
        const m = "Bu hesap seçtiğiniz rolde kayıtlı değil. Lütfen kendi rolünüzü seçin.";
        try { sessionStorage.setItem("loginMsg", m); } catch { /* yok say */ }
        await supabase.auth.signOut(); setBusy(false); setMsg(m); return;
      }
    }
    setBusy(false);
    if (error) setMsg(/fetch|network/i.test(error.message) ? "Sunucuya ulaşılamadı. İnternet bağlantınızı kontrol edin." : "Kullanıcı adı veya şifre hatalı.");
  }

  return (
    <main className="login">
      <div className="box">
        <div className="brand"><span className="logo" style={{ color: "#fff" }}><Icon name="box" /></span>SwiftStock</div>
        <p className="sub">Mobil Depo ve Stok Takip Sistemi</p>
        {!configured && <div className="notice err">Yapılandırma eksik: Supabase ortam değişkenleri tanımlı değil.</div>}
        {inactive && <div className="notice warn" role="alert">Hesabınız pasif durumda veya henüz etkinleştirilmemiş. Yöneticinizle görüşün.</div>}
        {!role ? (
          <div>
            <h2 style={{ fontSize: 18, margin: "8px 0 4px" }}>Rolünüzü seçin</h2>
            {msg && <div className="notice err" role="alert">{msg}</div>}
            {(["personel", "sorumlu", "satin_alma", "yonetici"] as const).map((r, i) => (
              <button key={r} type="button" className={i ? "btn ghost" : "btn"} style={i ? { marginTop: 10 } : undefined} onClick={() => { setRole(r); setMsg(null); }}>{ROLE_LABEL[r]}</button>
            ))}
          </div>
        ) : (
        <form onSubmit={submit}>
          <h2 style={{ fontSize: 18, margin: "8px 0 4px" }}>{ROLE_LABEL[role as "personel"]} girişi</h2>
          <label className="lbl" htmlFor="u">Kullanıcı adı veya e-posta</label>
          <input id="u" className="inp" autoComplete="username" autoCapitalize="none" required value={user} onChange={(e) => setUser(e.target.value)} placeholder="örn. ahmet.yilmaz" />
          <label className="lbl" htmlFor="pw">Şifre</label>
          <input id="pw" className="inp" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          {msg && <div className="notice err" role="alert">{msg}</div>}
          <button className="btn" disabled={busy || !configured}>{busy ? "Giriş yapılıyor…" : "Giriş yap"}</button>
          <button type="button" className="btn ghost" style={{ marginTop: 10 }} onClick={() => { setRole(null); setMsg(null); setPassword(""); }}>Rolü değiştir</button>
        </form>
        )}
      </div>
    </main>
  );
}
