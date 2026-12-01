/**
 * Supabase config from EXPO_PUBLIC_SUPABASE_URL / EXPO_PUBLIC_SUPABASE_ANON_KEY
 * (app/.env, gitignored; see .env.example). Expo inlines EXPO_PUBLIC_* at bundle
 * time, so they must be read with static `process.env.X` access.
 * Only the public anon key belongs here, never the service_role key.
 */
export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

export function readSupabaseConfig(): SupabaseConfig | null {
  const url = (process.env.EXPO_PUBLIC_SUPABASE_URL ?? '').trim().replace(/\/$/, '');
  const anonKey = (process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '').trim();
  if (!url.startsWith('http') || !anonKey || anonKey.startsWith('YOUR-')) return null;
  return { url, anonKey };
}
