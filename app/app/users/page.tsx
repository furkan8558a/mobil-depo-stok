"use client";
import { FormEvent, useCallback, useEffect, useState } from "react";
import { createClient } from "@supabase/supabase-js";
import Shell from "@/components/Shell";
import { supabase, SUPABASE_URL, SUPABASE_KEY } from "@/lib/supabase";
import { useAuth, toEmail, ROLE_LABEL, Role } from "@/lib/auth";
import { callRpc } from "@/lib/rpc";

type U = { id: string; full_name: string; email: string | null; role: Role; is_active: boolean };
type W = { id: string; code: string; name: string };

export default function Users() {
  const { profile } = useAuth();
  const [users, setUsers] = useState<U[]>([]);
  const [whs, setWhs] = useState<W[]>([]);
  const [asg, setAsg] = useState<Record<string, string[]>>({});
  const [edit, setEdit] = useState<Record<string, { role: Role; active: boolean }>>({});
  const [note, setNote] = useState<{ kind: string; text: string } | null>(null);
  const [nu, setNu] = useState({ name: "", user: "", pw: "" });
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const [u, w, a] = await Promise.all([
      supabase.from("profiles").select("id, full_name, email, role, is_active").order("email"),
      supabase.from("warehouses").select("id, code, name").order("code"),
      supabase.from("user_warehouses").select("user_id, warehouse_id"),
    ]);
    const us = (u.data as U[]) ?? [];
    setUsers(us); setWhs((w.data as W[]) ?? []);
    const m: Record<string, string[]> = {}; (a.data ?? []).forEach((r: any) => (m[r.user_id] ??= []).push(r.warehouse_id)); setAsg(m);
    setEdit(Object.fromEntries(us.map((x) => [x.id, { role: x.role, active: x.is_active }])));
  }, []);
  useEffect(() => { load(); }, [load]);

  // Hesap oluşturma: ayrı, oturum tutmayan bir istemciyle signUp (gizli anahtar GEREKMEZ). Hesap PASİF doğar.
  async function create(e: FormEvent) {
    e.preventDefault(); setNote(null);
    if (nu.pw.length < 8) return setNote({ kind: "err", text: "Şifre en az 8 karakter olmalı." });
    setBusy(true);
    const tmp = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });
    const { error } = await tmp.auth.signUp({ email: toEmail(nu.user), password: nu.pw, options: { data: { full_name: nu.name.trim() } } });
    setBusy(false);
    if (error) return setNote({ kind: "err", text: /already|registered/i.test(error.message) ? "Bu kullanıcı adı/e-posta zaten kayıtlı." : "Hesap oluşturulamadı: " + error.message });
    setNu({ name: "", user: "", pw: "" });
    setNote({ kind: "ok", text: "Hesap oluşturuldu (pasif). Aşağıdan rol ve depo atayıp ‘Aktif’ yaparak etkinleştirin." });
    setTimeout(load, 600);
  }
  async function save(id: string) {
    setNote(null);
    const e = edit[id];
    const r = await callRpc("rpc_user_set_access", { p_user: id, p_active: e.active, p_role: e.role, p_warehouses: e.role === "personel" ? asg[id] ?? [] : [] });
    setNote(r.ok ? { kind: "ok", text: "Kullanıcı yetkileri kaydedildi." } : { kind: r.uncertain ? "warn" : "err", text: r.message });
    load();
  }
  const toggle = (id: string, w: string) => setAsg({ ...asg, [id]: (asg[id] ?? []).includes(w) ? (asg[id] ?? []).filter((x) => x !== w) : [...(asg[id] ?? []), w] });

  return (
    <Shell title="Kullanıcı Yönetimi" roles={["yonetici"]}>
      <h1 className="pagetitle">Kullanıcı yönetimi</h1>
      <p className="sub">Hesap oluşturun, rol ve depo yetkisi verin, hesapları pasife alın. Yeni hesaplar pasif doğar.</p>
      {note && <div className={"notice " + note.kind} role="status">{note.text}</div>}
      <form className="card" onSubmit={create}>
        <h2 style={{ marginTop: 0 }}>Yeni kullanıcı hesabı</h2>
        <div className="filters">
          <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="nn">Ad soyad</label><input id="nn" className="inp" required value={nu.name} onChange={(e) => setNu({ ...nu, name: e.target.value })} /></div>
          <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="nu">Kullanıcı adı veya e-posta</label><input id="nu" className="inp" required autoCapitalize="none" value={nu.user} onChange={(e) => setNu({ ...nu, user: e.target.value })} placeholder="ör. ali.veli" /></div>
          <div><label className="lbl" style={{ marginTop: 0 }} htmlFor="np">Geçici şifre</label><input id="np" className="inp" type="password" required minLength={8} autoComplete="new-password" value={nu.pw} onChange={(e) => setNu({ ...nu, pw: e.target.value })} /></div>
        </div>
        <button className="btn" disabled={busy}>{busy ? "Oluşturuluyor…" : "Hesabı oluştur"}</button>
      </form>
      {users.map((u) => {
        const e = edit[u.id] ?? { role: u.role, active: u.is_active }, me = u.id === profile?.id;
        return (
          <div className="card" key={u.id}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
              <div><strong>{u.full_name || "(adsız)"}</strong><div className="muted">{u.email}</div></div>
              <span className={"pill " + (u.is_active ? "ok" : "err")}>{u.is_active ? "Aktif" : "Pasif"} · {ROLE_LABEL[u.role]}</span></div>
            {me ? <div className="notice warn">Kendi hesabınızın rolünü veya durumunu değiştiremezsiniz.</div> : (
              <>
                <div className="filters">
                  <div><label className="lbl" htmlFor={"r" + u.id}>Rol</label>
                    <select id={"r" + u.id} className="inp" value={e.role} onChange={(x) => setEdit({ ...edit, [u.id]: { ...e, role: x.target.value as Role } })}>
                      {(Object.keys(ROLE_LABEL) as Role[]).map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</select></div>
                  <div><label className="lbl">Durum</label><label style={{ display: "flex", gap: 8, alignItems: "center", minHeight: 48 }}><input type="checkbox" style={{ width: 22, height: 22 }} checked={e.active} onChange={(x) => setEdit({ ...edit, [u.id]: { ...e, active: x.target.checked } })} /> Hesap aktif</label></div>
                </div>
                {e.role === "personel" && <div><label className="lbl">Yetkili depolar</label>{whs.map((w) => (
                  <label key={w.id} style={{ display: "flex", gap: 8, alignItems: "center", minHeight: 40 }}><input type="checkbox" style={{ width: 20, height: 20 }} checked={(asg[u.id] ?? []).includes(w.id)} onChange={() => toggle(u.id, w.id)} /> {w.name}</label>))}</div>}
                <button className="btn small" style={{ marginTop: 12 }} onClick={() => save(u.id)}>Kaydet</button>
              </>
            )}
          </div>
        );
      })}
    </Shell>
  );
}
