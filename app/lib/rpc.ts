import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "./supabase";
import { parseError, RpcResult } from "./errors";

// RPC cagrisi: 15 sn zaman asimi. Zaman asimi/baglanti kopmasi "belirsiz" sayilir ve ayni
// idempotency anahtariyla yeniden gonderilebilir (sunucu cift kayit olusturmaz).
export async function callRpc(fn: string, args: Record<string, unknown>, timeoutMs = 15000, client: SupabaseClient = supabase): Promise<RpcResult> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const { data, error } = await client.rpc(fn, args).abortSignal(ctrl.signal);
    if (error) return { ok: false, ...parseError(error) };
    return { ok: true, data, duplicate: Boolean((data as any)?.duplicate) };
  } catch (e: any) {
    return { ok: false, ...parseError({ message: e?.name === "AbortError" ? "timeout abort" : String(e?.message ?? e) }) };
  } finally {
    clearTimeout(timer);
  }
}

export const newKey = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Date.now()) + Math.random());
