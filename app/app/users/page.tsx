"use client";
import { useCallback, useEffect, useState } from "react";
import Shell from "@/components/Shell";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/lib/auth";
import { callRpc } from "@/lib/rpc";

type U = { id: string; full_name: string; email: string | null; role: string; is_active: boolean };
type W = { id: string; code: string; name: string };

export default function Users() {
  const { profile } = useAuth();
  const [users, setUsers] = useState<U[]>([]);
  const [whs, setWhs] = useState<W[]>([]);
  const [asg, setAsg] = useState<Record<string, string[]>>({});
  const [act, setAct] = useState<Record<string, boolean>>({});
  const [note, setNote] = useState<{ kind: string; text: string } | null>(null);

  const load = useCallback(async () => {
    const [u, w, a] = await Promise.all([
      supabase.from("profiles").select("id, full_name, email, role, is_active").order("email"),
      supabase.from("warehouses").select("id, code, name").order("code"),
      supabase.from("user_warehouses").select("user_id, warehouse_id"),
    ]);
    const us = (u.data as U[]) ?? [];
    setUsers(us); setWhs((w.data as W[]) ?? []);
    const m: Record<string, string[]> = {}; (a.data ?? []).forEach((r: any) => (m[r.user_id] ??= []).push(r.warehouse_id)); setAsg(m);
    setAct(Object.fromEntries(us.map((x) => [x.id, x.is_active])));
  }, []);
  useEffect(() => { if (profile?.role === "sorumlu") load(); }, [profile, load]);

  if (profile && profile.role !== "sorumlu")
    return <Shell title="Kullanıcılar"><div className="notice err">Kullanıcı yetkileri yalnızca depo sorumlusu tarafından yönetilebilir.</div></Shell>;

  async function save(id: string) {
    setNote(null);
    const r = await callRpc("rpc_user_set_access", { p_user: id, p_active: act[id], p_warehouses: asg[id] ?? [] });
    setNote(r.ok ? { kind: "ok", text: "Kullanıcı yetkileri kaydedildi." } : { kind: r.uncertain ? "warn" : "err", text: r.message });
    load();
  }
  const toggle = (id: string, w: string) => setAsg({ ...asg, [id]: (asg[id] ?? []).includes(w) ? (asg[id] ?? []).filter((x) => x !== w) : [...(asg[id] ?? []), w] });

  return (
    <Shell title="Kullanıcı yetkileri">
      <h1>Kullanıcı yetkileri</h1>
      <p className="muted">Yeni hesaplar pasif doğar. Etkinleştirin ve çalışacağı depoları seçin. Rol değişikliği güvenlik nedeniyle uygulamadan yapılamaz.</p>
      {note && <div className={"notice " + note.kind} role="status">{note.text}</div>}
      {users.map((u) => (
        <div className="card" key={u.id}>
          <strong>{u.full_name || u.email || u.id.slice(0, 8)}</strong>
          <div className="muted">{u.email} · {u.role === "sorumlu" ? "Depo sorumlusu" : "Depo personeli"}</div>
          <label className="lbl"><input type="checkbox" checked={!!act[u.id]} onChange={(e) => setAct({ ...act, [u.id]: e.target.checked })} /> Hesap aktif</label>
          {u.role !== "sorumlu" && whs.map((w) => (
            <label className="lbl" key={w.id} style={{ fontWeight: 400 }}><input type="checkbox" checked={(asg[u.id] ?? []).includes(w.id)} onChange={() => toggle(u.id, w.id)} /> {w.code} – {w.name}</label>
          ))}
          <button className="btn" onClick={() => save(u.id)}>Kaydet</button>
        </div>
      ))}
    </Shell>
  );
}
