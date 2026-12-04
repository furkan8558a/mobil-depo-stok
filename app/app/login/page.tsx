"use client";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase, configured } from "@/lib/supabase";
import { useAuth, toEmail } from "@/lib/auth";
import Icon from "@/components/Icon";

export default function Login() {
  const router = useRouter();
  const { signedIn, inactive, clearInactive } = useAuth();
  const [user, setUser] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (signedIn) router.replace("/"); }, [signedIn, router]);

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null); clearInactive();
    const { error } = await supabase.auth.signInWithPassword({ email: toEmail(user), password });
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
        <form onSubmit={submit}>
          <label className="lbl" htmlFor="u">Kullanıcı adı veya e-posta</label>
          <input id="u" className="inp" autoComplete="username" autoCapitalize="none" required value={user} onChange={(e) => setUser(e.target.value)} placeholder="örn. ahmet.yilmaz" />
          <label className="lbl" htmlFor="pw">Şifre</label>
          <input id="pw" className="inp" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
          {msg && <div className="notice err" role="alert">{msg}</div>}
          <button className="btn" disabled={busy || !configured}>{busy ? "Giriş yapılıyor…" : "Giriş yap"}</button>
        </form>
      </div>
    </main>
  );
}
