"use client";

import { createClient, SupabaseClient } from "@supabase/supabase-js";

let client: SupabaseClient | null = null;

export function getSupabase(): SupabaseClient {
  if (!client) {
    const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
    const key = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
    client = createClient(url, key);
  }
  return client;
}
