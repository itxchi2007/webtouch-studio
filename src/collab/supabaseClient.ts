import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL_KEY = "webtouch.supabaseUrl.v1";
const SUPABASE_ANON_KEY = "webtouch.supabaseAnonKey.v1";

export const SUPABASE_SETUP_SQL = `-- Run once in Supabase -> SQL Editor
create table if not exists public.webtouch_rooms (
  room_id text primary key,
  project_name text not null default 'Shared Workspace',
  state_b64 text not null,
  updated_at timestamptz not null default now()
);

alter table public.webtouch_rooms enable row level security;

create policy "Public rooms read" on public.webtouch_rooms
  for select using (true);
create policy "Public rooms insert" on public.webtouch_rooms
  for insert with check (true);
create policy "Public rooms update" on public.webtouch_rooms
  for update using (true);`;

export function getSupabaseConfig(): {
  url: string;
  anonKey: string;
  fromEnv: boolean;
} {
  const envUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  if (envUrl?.trim() && envKey?.trim()) {
    return { url: envUrl.trim(), anonKey: envKey.trim(), fromEnv: true };
  }
  try {
    return {
      url: localStorage.getItem(SUPABASE_URL_KEY) ?? "",
      anonKey: localStorage.getItem(SUPABASE_ANON_KEY) ?? "",
      fromEnv: false,
    };
  } catch {
    return { url: "", anonKey: "", fromEnv: false };
  }
}

export function saveSupabaseConfig(url: string, anonKey: string): void {
  try {
    localStorage.setItem(SUPABASE_URL_KEY, url.trim());
    localStorage.setItem(SUPABASE_ANON_KEY, anonKey.trim());
  } catch {
    // ignore storage errors
  }
}

export function createSupabaseRoomClient(): SupabaseClient | null {
  const { url, anonKey } = getSupabaseConfig();
  if (!url || !anonKey) return null;
  return createClient(url, anonKey, {
    realtime: {
      params: { eventsPerSecond: 25 },
    },
  });
}
