import { supabase } from './supabase';

/**
 * Fryyday backend calls (Supabase: login, profiles, plans, join requests, chat, votes).
 *
 * Every function resolves { ok: true, data } or { ok: false, error } and never throws,
 * so screens can show a message instead of crashing. Pass `db` in tests; the app uses
 * the shared client. When Supabase is not configured every call answers "not connected".
 */

const OFF = 'The server is not connected yet.';
const FRIENDLY = [
  [/invalid login credentials/i, 'Wrong email or password.'],
  [/already registered|already been registered/i, 'That email already has an account. Log in instead.'],
  [/email not confirmed/i, 'Please confirm your email first. Check your inbox.'],
  [/plan is full/i, 'This plan is full.'],
  [/only the host/i, 'Only the host can do that.'],
  [/duplicate key/i, 'You already did that.'],
  [/row-level security|permission denied/i, 'You are not allowed to do that.'],
  [/failed to fetch|network/i, 'No connection. Check your internet and try again.'],
];

export function friendlyError(error) {
  const raw = typeof error === 'string' ? error : String(error?.message || '');
  const hit = FRIENDLY.find(([re]) => re.test(raw));
  return hit ? hit[1] : raw || 'Something went wrong. Please try again.';
}

async function run(db, work) {
  if (!db) return { ok: false, error: OFF };
  try {
    const { data, error } = await work(db);
    if (error) return { ok: false, error: friendlyError(error) };
    return { ok: true, data: data ?? null };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

const emailOk = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || '').trim());

/* ───────── login ───────── */

export function signUpEmail(email, password, name = '', db = supabase) {
  if (!emailOk(email)) return Promise.resolve({ ok: false, field: 'email', error: 'Enter a valid email.' });
  if (String(password || '').length < 8) return Promise.resolve({ ok: false, field: 'password', error: 'Use at least 8 characters.' });
  return run(db, (c) => c.auth.signUp({ email: email.trim(), password, options: { data: { name: String(name).trim().slice(0, 60) } } }));
}

export function signInEmail(email, password, db = supabase) {
  if (!emailOk(email)) return Promise.resolve({ ok: false, field: 'email', error: 'Enter a valid email.' });
  if (!password) return Promise.resolve({ ok: false, field: 'password', error: 'Enter your password.' });
  return run(db, (c) => c.auth.signInWithPassword({ email: email.trim(), password }));
}

/** `idToken` is the credential the Google button returns. Supabase verifies its signature. */
export function signInGoogle(idToken, db = supabase) {
  if (!idToken) return Promise.resolve({ ok: false, error: 'Google sign-in did not finish. Please try again.' });
  return run(db, (c) => c.auth.signInWithIdToken({ provider: 'google', token: idToken }));
}

export function signOut(db = supabase) {
  return run(db, async (c) => ({ data: null, error: (await c.auth.signOut()).error }));
}

/** The logged-in user ({ id, email }) and access token, or null. */
export async function currentSession(db = supabase) {
  const res = await run(db, (c) => c.auth.getSession());
  const s = res.ok ? res.data?.session : null;
  return s?.user ? { id: s.user.id, email: s.user.email || '', token: s.access_token } : null;
}

/* ───────── profile ───────── */

export function getProfile(userId, db = supabase) {
  return run(db, (c) => c.from('profiles').select('*').eq('id', userId).maybeSingle());
}

const PROFILE_FIELDS = ['name', 'photo_url', 'bio', 'city', 'area', 'interests', 'discoverable'];

export function saveProfile(userId, fields, db = supabase) {
  const patch = {};
  PROFILE_FIELDS.forEach((k) => {
    if (fields[k] !== undefined) patch[k] = fields[k];
  });
  if (!Object.keys(patch).length) return Promise.resolve({ ok: true, data: null });
  return run(db, (c) => c.from('profiles').update(patch).eq('id', userId).select().maybeSingle());
}

/* ───────── plans ───────── */

/** Database row (with its members) → the plan shape the screens use. */
export function rowToPlan(row) {
  const members = Array.isArray(row.plan_members) ? row.plan_members : [];
  return {
    id: row.id,
    title: row.title,
    activity: row.activity,
    hostId: row.host_id,
    start: new Date(row.starts_at).getTime(),
    durationMin: row.duration_min,
    venue: row.venue_name || '',
    area: row.area || '',
    city: row.city,
    capacity: row.capacity,
    attendees: members.filter((m) => m.role !== 'host').map((m) => m.user_id),
    image: row.cover_url || null,
    about: row.about || '',
    status: row.status,
    cancelReason: row.cancel_reason || '',
    audience: row.audience,
    ups: row.ups || 0,
    downs: row.downs || 0,
    chatId: row.id,
    createdAt: new Date(row.created_at).getTime(),
  };
}

/** The app's plan fields → database columns. Only known fields are sent. */
export function planToRow(plan) {
  const row = {};
  const put = (k, v) => {
    if (v !== undefined) row[k] = v;
  };
  put('title', plan.title?.trim());
  put('activity', plan.activity);
  put('about', plan.about?.trim());
  put('venue_name', plan.venue);
  put('area', plan.area);
  put('city', plan.city);
  put('starts_at', plan.start !== undefined ? new Date(plan.start).toISOString() : undefined);
  put('duration_min', plan.durationMin);
  put('capacity', plan.capacity);
  put('audience', plan.audience);
  put('cover_url', plan.image);
  return row;
}

const PLAN_SELECT = '*, plan_members(user_id, role)';

export async function listPlans({ city, status = 'upcoming', limit = 100 } = {}, db = supabase) {
  const res = await run(db, (c) => {
    let q = c.from('plans').select(PLAN_SELECT).eq('status', status);
    if (city) q = q.eq('city', city);
    return q.order('starts_at', { ascending: true }).limit(limit);
  });
  return res.ok ? { ok: true, data: (res.data || []).map(rowToPlan) } : res;
}

export async function createPlan(hostId, plan, db = supabase) {
  const row = { ...planToRow(plan), host_id: hostId };
  if (!row.title || row.title.length < 3) return { ok: false, field: 'title', error: 'Give the plan a title (3+ letters).' };
  if (!row.city) return { ok: false, field: 'city', error: 'Pick a city.' };
  if (!(row.capacity >= 2 && row.capacity <= 50)) return { ok: false, field: 'capacity', error: 'Spots must be between 2 and 50.' };
  const res = await run(db, (c) => c.from('plans').insert(row).select(PLAN_SELECT).single());
  return res.ok ? { ok: true, data: rowToPlan(res.data) } : res;
}

export async function updatePlan(planId, changes, db = supabase) {
  const res = await run(db, (c) => c.from('plans').update(planToRow(changes)).eq('id', planId).select(PLAN_SELECT).single());
  return res.ok ? { ok: true, data: rowToPlan(res.data) } : res;
}

export function cancelPlan(planId, reason = '', db = supabase) {
  return run(db, (c) => c.from('plans').update({ status: 'cancelled', cancel_reason: String(reason).slice(0, 300) }).eq('id', planId));
}

/* ───────── joining ───────── */

export function requestJoin(planId, userId, message = '', db = supabase) {
  return run(db, (c) =>
    c.from('join_requests').insert({ plan_id: planId, user_id: userId, message: String(message).slice(0, 300) }).select().single(),
  );
}

export function withdrawRequest(planId, userId, db = supabase) {
  return run(db, (c) => c.from('join_requests').delete().eq('plan_id', planId).eq('user_id', userId));
}

/** Host accepts or declines. The database checks the host and the free spots in one step. */
export function decideRequest(requestId, accept, db = supabase) {
  return run(db, (c) => c.rpc('decide_join_request', { req: requestId, decision: accept ? 'accepted' : 'declined' }));
}

export function leavePlan(planId, userId, db = supabase) {
  return run(db, (c) => c.from('plan_members').delete().eq('plan_id', planId).eq('user_id', userId));
}

/** Requests I sent plus requests for plans I host (row-level security returns only those). */
export function listRequests(db = supabase) {
  return run(db, (c) => c.from('join_requests').select('*').order('created_at', { ascending: false }).limit(200));
}

/* ───────── votes ───────── */

/** value: 1, -1, or 0 to remove my vote. */
export function setVote(planId, userId, value, db = supabase) {
  if (value !== 1 && value !== -1) return run(db, (c) => c.from('plan_votes').delete().eq('plan_id', planId).eq('user_id', userId));
  return run(db, (c) => c.from('plan_votes').upsert({ plan_id: planId, user_id: userId, value }));
}

/* ───────── chat ───────── */

export const rowToMessage = (row) => ({
  id: row.id,
  from: row.kind === 'system' ? 'system' : row.sender_id,
  kind: row.kind === 'system' ? 'system' : undefined,
  text: row.text,
  at: new Date(row.created_at).getTime(),
});

export async function listMessages(planId, { limit = 200 } = {}, db = supabase) {
  const res = await run(db, (c) =>
    c.from('messages').select('*').eq('chat_plan_id', planId).order('created_at', { ascending: false }).limit(limit),
  );
  return res.ok ? { ok: true, data: (res.data || []).map(rowToMessage).reverse() } : res;
}

export async function sendMessage(planId, userId, text, db = supabase) {
  const body = String(text || '').trim().slice(0, 2000);
  if (!body) return { ok: false, error: 'Type a message first.' };
  const res = await run(db, (c) => c.from('messages').insert({ chat_plan_id: planId, sender_id: userId, text: body }).select().single());
  return res.ok ? { ok: true, data: rowToMessage(res.data) } : res;
}

/** Live new messages for one plan chat. Returns a function that stops listening. */
export function onMessages(planId, onMessage, db = supabase) {
  if (!db) return () => {};
  const channel = db
    .channel(`chat:${planId}`)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `chat_plan_id=eq.${planId}` }, (payload) =>
      onMessage(rowToMessage(payload.new)),
    )
    .subscribe();
  return () => {
    db.removeChannel(channel);
  };
}
