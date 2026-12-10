"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import Shell from "@/components/Shell";
import { supabase, SUPABASE_URL, SUPABASE_KEY } from "@/lib/supabase";
import { useAuth, ROLE_LABEL, toEmail } from "@/lib/auth";
import { checkPassword } from "@/lib/password";

type Note = { kind: "ok" | "err" | "warn"; text: string } | null;
type Enroll = { id: string; qr: string; secret: string };

export default function Account() {
  const { profile } = useAuth();
  const [whNames, setWhNames] = useState<string[]>([]);
  // şifre
  const [oldPw, setOldPw] = useState(""); const [newPw, setNewPw] = useState(""); const [newPw2, setNewPw2] = useState("");
  const [pwNote, setPwNote] = useState<Note>(null); const [pwBusy, setPwBusy] = useState(false);
  // 2FA
  const [factorId, setFactorId] = useState<string | null>(null);   // doğrulanmış TOTP faktörü (varsa 2FA açık)
  const [enroll, setEnroll] = useState<Enroll | null>(null);
  const [code, setCode] = useState(""); const [mfaNote, setMfaNote] = useState<Note>(null); const [mfaBusy, setMfaBusy] = useState(false);

  const loadFactors = useCallback(async () => {
    const { data } = await supabase.auth.mfa.listFactors();
    setFactorId(data?.totp?.[0]?.id ?? null);
  }, []);
  useEffect(() => { loadFactors(); }, [loadFactors]);
  useEffect(() => {
    if (!profile) return;
    if (profile.role !== "personel") { setWhNames(["Tüm depolar"]); return; }
    supabase.from("warehouses").select("id, name").in("id", profile.warehouseIds.length ? profile.warehouseIds : ["00000000-0000-0000-0000-000000000000"])
      .then(({ data }) => setWhNames((data ?? []).map((w: any) => w.name)));
  }, [profile]);

  async function changePw(e: FormEvent) {
    e.preventDefault(); if (!profile) return; setPwNote(null);
    const bad = checkPassword(newPw, oldPw);
    if (bad) return setPwNote({ kind: "err", text: bad });
    if (newPw !== newPw2) return setPwNote({ kind: "err", text: "Yeni şifre ile tekrarı aynı değil." });
    setPwBusy(true);
    // Eski şifreyi, mevcut oturumu etkilemeyen ayrı bir istemciyle doğrula
    const probe = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const chk = await probe.auth.signInWithPassword({ email: profile.email ?? toEmail(""), password: oldPw });
    if (chk.error) { setPwBusy(false); return setPwNote({ kind: "err", text: "Mevcut şifre hatalı." }); }
    const { error } = await supabase.auth.updateUser({ password: newPw });
    setPwBusy(false);
    if (error) {
      const m = /aal2|mfa/i.test(error.message) ? "Bu işlem için doğrulama kodu gerekir; çıkış yapıp kodla yeniden girin."
        : /at least|weak|short|characters/i.test(error.message) ? "Şifre sunucu kurallarını karşılamıyor. Daha uzun ve karmaşık bir şifre deneyin." : "Şifre değiştirilemedi: " + error.message;
      return setPwNote({ kind: "err", text: m });
    }
    setOldPw(""); setNewPw(""); setNewPw2("");
    setPwNote({ kind: "ok", text: "Şifreniz değiştirildi. Bir sonraki girişte yeni şifreyi kullanın." });
  }

  async function startEnroll() {
    setMfaNote(null); setMfaBusy(true);
    // Yarım kalmış eski kurulumları temizle
    const { data: all } = await supabase.auth.mfa.listFactors();
    for (const f of (all as any)?.all ?? []) if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "SwiftStock " + Date.now() });
    setMfaBusy(false);
    if (error || !data) return setMfaNote({ kind: "err", text: "2FA kurulumu başlatılamadı: " + (error?.message ?? "bilinmeyen hata") });
    setEnroll({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret }); setCode("");
  }
  async function confirmEnroll(e: FormEvent) {
    e.preventDefault(); if (!enroll) return; setMfaBusy(true); setMfaNote(null);
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: enroll.id, code: code.trim() });
    setMfaBusy(false);
    if (error) return setMfaNote({ kind: "err", text: "Kod hatalı veya süresi dolmuş. Telefondaki güncel 6 haneli kodu girin." });
    setEnroll(null); setCode(""); await loadFactors();
    setMfaNote({ kind: "ok", text: "İki aşamalı doğrulama açıldı. Bir sonraki girişte şifreden sonra kod istenecek." });
  }
  async function cancelEnroll() { if (enroll) await supabase.auth.mfa.unenroll({ factorId: enroll.id }); setEnroll(null); setCode(""); }
  async function disable() {
    if (!factorId) return; setMfaBusy(true); setMfaNote(null);
    const { error } = await supabase.auth.mfa.unenroll({ factorId });
    setMfaBusy(false);
    if (error) return setMfaNote({ kind: "err", text: "2FA kapatılamadı: " + error.message });
    await loadFactors(); setMfaNote({ kind: "ok", text: "İki aşamalı doğrulama kapatıldı." });
  }

  if (!profile) return <Shell title="Hesabım"><p className="muted">Yükleniyor…</p></Shell>;
  return (
    <Shell title="Hesabım">
      <h1 className="pagetitle">Hesabım</h1>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Hesap bilgileri</h2>
        <div className="tablewrap"><table><tbody>
          <tr><td className="muted">Ad soyad</td><td><b>{profile.full_name}</b></td></tr>
          <tr><td className="muted">Kullanıcı adı</td><td>{(profile.email ?? "").split("@")[0]}</td></tr>
          <tr><td className="muted">Rol</td><td>{ROLE_LABEL[profile.role]}</td></tr>
          {profile.department && <tr><td className="muted">Birim</td><td>{profile.department}</td></tr>}
          <tr><td className="muted">Yetkili depolar</td><td>{whNames.join(", ") || "—"}</td></tr>
        </tbody></table></div>
      </div>

      <form className="card" onSubmit={changePw}>
        <h2 style={{ marginTop: 0 }}>Şifre değiştir</h2>
        <p className="reqnote"><span className="req" aria-hidden="true" />Zorunlu alan. Yeni şifre en az 8 karakter, en az bir harf ve bir rakam içermeli.</p>
        <label className="lbl" htmlFor="op">Mevcut şifre<span className="req" title="Zorunlu alan" aria-label="zorunlu" /></label>
        <input id="op" className="inp" type="password" autoComplete="current-password" required value={oldPw} onChange={(e) => setOldPw(e.target.value)} />
        <label className="lbl" htmlFor="np">Yeni şifre<span className="req" title="Zorunlu alan" aria-label="zorunlu" /></label>
        <input id="np" className="inp" type="password" autoComplete="new-password" required value={newPw} onChange={(e) => setNewPw(e.target.value)} />
        <label className="lbl" htmlFor="np2">Yeni şifre (tekrar)<span className="req" title="Zorunlu alan" aria-label="zorunlu" /></label>
        <input id="np2" className="inp" type="password" autoComplete="new-password" required value={newPw2} onChange={(e) => setNewPw2(e.target.value)} />
        {pwNote && <div className={"notice " + pwNote.kind} role={pwNote.kind === "err" ? "alert" : "status"}>{pwNote.text}</div>}
        <button className="btn" disabled={pwBusy}>{pwBusy ? "Kaydediliyor…" : "Şifreyi değiştir"}</button>
      </form>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>İki aşamalı doğrulama (2FA)</h2>
        <p className="muted" style={{ marginTop: 0 }}>Şifrenize ek olarak telefondaki doğrulama uygulamasından (Google Authenticator, Microsoft Authenticator vb.) 6 haneli kod istenir. İsteğe bağlıdır; telefon numarası veya başka kişisel bilgi gerekmez.</p>
        {mfaNote && <div className={"notice " + mfaNote.kind} role={mfaNote.kind === "err" ? "alert" : "status"}>{mfaNote.text}</div>}
        {!enroll && factorId && (<>
          <div className="notice ok">Durum: <b>Açık</b>. Girişte şifreden sonra doğrulama kodu istenir.</div>
          <button className="btn ghost" disabled={mfaBusy} onClick={disable}>2FA’yı kapat</button>
        </>)}
        {!enroll && !factorId && (<>
          <div className="notice warn">Durum: <b>Kapalı</b>.</div>
          <button className="btn" disabled={mfaBusy} onClick={startEnroll}>{mfaBusy ? "Hazırlanıyor…" : "2FA’yı etkinleştir"}</button>
        </>)}
        {enroll && (
          <form onSubmit={confirmEnroll}>
            <ol style={{ paddingLeft: 20 }}>
              <li>Telefonunuza bir doğrulama uygulaması kurun.</li>
              <li>Uygulamada “QR kod tara” seçeneğiyle aşağıdaki kodu okutun.</li>
              <li>Uygulamanın gösterdiği 6 haneli kodu aşağıya yazın.</li>
            </ol>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={enroll.qr} alt="2FA QR kodu" width={200} height={200} style={{ background: "#fff", padding: 8, borderRadius: 12, border: "1px solid var(--line)" }} />
            <p className="muted">QR okutamıyorsanız anahtarı uygulamaya elle girin: <b style={{ wordBreak: "break-all" }}>{enroll.secret}</b></p>
            <label className="lbl" htmlFor="cd">Doğrulama kodu<span className="req" title="Zorunlu alan" aria-label="zorunlu" /></label>
            <input id="cd" className="inp" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="123456" />
            <div className="btnrow"><button className="btn" disabled={mfaBusy || code.length !== 6}>Doğrula ve etkinleştir</button><button type="button" className="btn ghost" disabled={mfaBusy} onClick={cancelEnroll}>Vazgeç</button></div>
          </form>
        )}
      </div>
    </Shell>
  );
}
