"use client";
import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase, configured } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";

export default function Login() {
  const router = useRouter();
  const { signedIn } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { if (signedIn) router.replace("/"); }, [signedIn, router]);

  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setMsg(null);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) setMsg(/fetch|network/i.test(error.message) ? "Sunucuya ulaşılamadı. Bağlantınızı kontrol edin." : "E-posta veya şifre hatalı.");
  }

  return (
    <main className="page" style={{ paddingTop: 48 }}>
      <h1>Depo ve Stok Takip</h1>
      <p className="muted">Hesabınızla giriş yapın.</p>
      {!configured && <div className="notice err">Yapılandırma eksik: Supabase ortam değişkenleri tanımlı değil.</div>}
      <form className="card" onSubmit={submit}>
        <label className="lbl" htmlFor="em">E-posta</label>
        <input id="em" className="inp" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <label className="lbl" htmlFor="pw">Şifre</label>
        <input id="pw" className="inp" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        {msg && <div className="notice err" role="alert">{msg}</div>}
        <button className="btn" disabled={busy || !configured}>{busy ? "Giriş yapılıyor…" : "Giriş yap"}</button>
      </form>
    </main>
  );
}
