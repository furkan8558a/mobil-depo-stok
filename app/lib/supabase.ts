import { createClient } from "@supabase/supabase-js";

// Yalnizca yayinlanabilir (anon/publishable) anahtar. Gizli/service-role anahtari bu projede HIC kullanilmaz.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const configured = Boolean(SUPABASE_URL && SUPABASE_KEY);

export const supabase = createClient(SUPABASE_URL || "http://localhost:54321", SUPABASE_KEY || "missing-key");
