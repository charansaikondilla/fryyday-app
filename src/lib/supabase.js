import { createClient } from '@supabase/supabase-js';

/**
 * Supabase connection. Set in .env (and as Cloudflare / GitHub variables for the live site):
 *   VITE_SUPABASE_URL=https://xxxx.supabase.co
 *   VITE_SUPABASE_ANON_KEY=<anon / publishable key>   (safe to ship; never put the service_role / secret key here)
 * Without both, `supabase` is null and the app keeps working with on-device data.
 */
const url = String(import.meta.env.VITE_SUPABASE_URL || '').trim();
const key = String(import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

/** Reads the "role" claim of a legacy JWT key without verifying it. '' when it is not a JWT. */
export function keyRole(k) {
  try {
    const part = String(k).split('.')[1] || '';
    const json = atob(part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '='));
    return String(JSON.parse(json).role || '');
  } catch {
    return '';
  }
}

/** Why the keys cannot be used, or '' when they are fine. A secret key must never reach the browser. */
export function supabaseConfigProblem(u = url, k = key) {
  if (!u && !k) return 'Supabase keys are not set.';
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(u)) return 'VITE_SUPABASE_URL must look like https://your-project.supabase.co';
  if (k.length <= 20) return 'VITE_SUPABASE_ANON_KEY is missing.';
  if (keyRole(k) === 'service_role' || k.startsWith('sb_secret_')) return 'That is a secret (service_role) key. Use the anon / publishable key instead.';
  return '';
}

export const supabaseEnabled = supabaseConfigProblem() === '';

export const supabase = supabaseEnabled
  ? createClient(url, key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null;

/** Quick health check used by the connection test. Resolves { ok, message }. */
export async function checkSupabase() {
  if (!supabase) return { ok: false, message: supabaseConfigProblem() };
  try {
    const { error } = await supabase.from('plans').select('id', { head: true, count: 'exact' }).limit(1);
    if (error) return { ok: false, message: error.message };
    return { ok: true, message: 'Connected to Supabase.' };
  } catch (e) {
    return { ok: false, message: e.message || 'Could not reach Supabase.' };
  }
}
