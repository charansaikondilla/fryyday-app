import { createClient } from '@supabase/supabase-js';

/**
 * Supabase connection. Set in .env (and as GitHub Actions variables for the live site):
 *   VITE_SUPABASE_URL=https://xxxx.supabase.co
 *   VITE_SUPABASE_ANON_KEY=<anon public key>   (safe to ship; never put the service_role key here)
 * Without both, `supabase` is null and the app keeps working with on-device data.
 */
const url = String(import.meta.env.VITE_SUPABASE_URL || '').trim();
const key = String(import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const supabaseEnabled = /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url) && key.length > 20;

export const supabase = supabaseEnabled
  ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null;

/** Quick health check used by the connection test. Resolves { ok, message }. */
export async function checkSupabase() {
  if (!supabase) return { ok: false, message: 'Supabase keys are not set.' };
  try {
    const { error } = await supabase.from('plans').select('id', { head: true, count: 'exact' }).limit(1);
    if (error) return { ok: false, message: error.message };
    return { ok: true, message: 'Connected to Supabase.' };
  } catch (e) {
    return { ok: false, message: e.message || 'Could not reach Supabase.' };
  }
}
