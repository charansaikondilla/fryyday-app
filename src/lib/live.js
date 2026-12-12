/**
 * Live layer: plans, join requests and plan chats shared between everyone through Supabase.
 *
 * The app keeps working from on-device data; this module publishes what you do and pulls what
 * others did. Every function resolves { ok, ... } and never throws. `mergeLive` is pure (it only
 * changes the state object it is given), so it is covered by tests.
 *
 * Ids: a server plan appears locally as "r-<uuid>", a server person as "u-<uuid>"; you are "me".
 */
import { supabase } from './supabase';
import { friendlyError, signInGoogle } from './backend';

export const liveEnabled = Boolean(supabase);
export const ME_ID = 'me';
export const planKey = (uuid) => `r-${uuid}`;
export const personKey = (uuid) => `u-${uuid}`;

const OWNER_KEY = 'fryyday:server-owner';
const OFFLINE = 'No connection. Check your internet and try again.';
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const cut = (v, n) => String(v ?? '').trim().slice(0, n);

async function run(db, work) {
  if (!db) return { ok: false, error: OFFLINE };
  try {
    const { data, error } = await work(db);
    if (error) return { ok: false, error: friendlyError(error) };
    return { ok: true, data: data ?? null };
  } catch (e) {
    return { ok: false, error: friendlyError(e) };
  }
}

/* ───────── session ───────── */

let linking = null;
let opening = null;
let guestRetryAt = 0; // when guest sessions are switched off on the server, do not ask again for a while

/** Google sign-in: open a Supabase session with the same Google token. */
export function linkGoogle(idToken, db = supabase) {
  if (!db) return Promise.resolve({ ok: false });
  linking = signInGoogle(idToken, db).finally(() => {
    linking = null;
  });
  return linking;
}

/**
 * The server user id for whoever is logged in on this device, creating a guest server identity
 * when there is none (phone + password accounts live on the device, so they get one here).
 * `accountId` keeps two accounts on one device from sharing a guest identity.
 */
export function ensureSession(accountId = '', db = supabase) {
  if (!db) return Promise.resolve(null);
  if (opening) return opening;
  opening = (async () => {
    try {
      if (linking) await linking;
      const { data } = await db.auth.getSession();
      const user = data?.session?.user;
      let owner = '';
      try {
        owner = localStorage.getItem(OWNER_KEY) || '';
      } catch {
        /* private mode */
      }
      if (user?.id && (!user.is_anonymous || !owner || owner === String(accountId))) {
        if (!owner) rememberOwner(accountId);
        return user.id;
      }
      if (Date.now() < guestRetryAt) return null;
      if (user?.id) await db.auth.signOut();
      const res = await db.auth.signInAnonymously();
      const id = res?.data?.user?.id || null;
      if (id) rememberOwner(accountId);
      else guestRetryAt = Date.now() + 5 * 60 * 1000;
      return id;
    } catch {
      return null;
    } finally {
      opening = null;
    }
  })();
  return opening;
}

function rememberOwner(accountId) {
  try {
    localStorage.setItem(OWNER_KEY, String(accountId || ''));
  } catch {
    /* private mode */
  }
}

/** Logging out of the app: end a Google server session, keep a guest one for the next login on this device. */
export async function endSession(db = supabase) {
  if (!db) return;
  try {
    const { data } = await db.auth.getSession();
    const user = data?.session?.user;
    if (user && !user.is_anonymous) await db.auth.signOut();
  } catch {
    /* nothing to end */
  }
}

/* ───────── writes ───────── */

export const pushProfile = (uid, user, db = supabase) =>
  run(db, (c) => c.from('profiles').update({ name: cut(user?.name, 60), city: user?.city || null, area: user?.area || null }).eq('id', uid));

/** App plan → database columns. The app counts open spots; the server counts everyone including the host. */
export function planRow(plan, city) {
  return {
    title: cut(plan.title, 100),
    activity: plan.activity || 'coffee',
    about: cut(plan.about, 1000),
    venue_name: cut(plan.venue, 120),
    area: cut(plan.area, 80),
    city: city || 'Hyderabad',
    starts_at: new Date(plan.start).toISOString(),
    duration_min: clamp(Number(plan.durationMin) || 90, 15, 1440),
    capacity: clamp((Number(plan.capacity) || 1) + 1, 2, 50),
    audience: plan.audience || 'everyone',
  };
}

export const publishPlan = (uid, plan, city, db = supabase) =>
  run(db, (c) => c.from('plans').insert({ ...planRow(plan, city), host_id: uid }).select('id').single());

export const updateLivePlan = (remoteId, plan, city, db = supabase) => run(db, (c) => c.from('plans').update(planRow(plan, city)).eq('id', remoteId));

export const cancelLivePlan = (remoteId, reason = '', db = supabase) =>
  run(db, (c) => c.from('plans').update({ status: 'cancelled', cancel_reason: cut(reason, 300) }).eq('id', remoteId));

export const joinLive = (remoteId, uid, message = '', db = supabase) =>
  run(db, (c) => c.from('join_requests').insert({ plan_id: remoteId, user_id: uid, message: cut(message, 300) }).select('id').single());

export const withdrawLive = (remoteId, uid, db = supabase) => run(db, (c) => c.from('join_requests').delete().eq('plan_id', remoteId).eq('user_id', uid));

export const leaveLive = (remoteId, uid, db = supabase) => run(db, (c) => c.from('plan_members').delete().eq('plan_id', remoteId).eq('user_id', uid));

export const decideLive = (requestId, accept, db = supabase) =>
  run(db, (c) => c.rpc('decide_join_request', { req: requestId, decision: accept ? 'accepted' : 'declined' }));

export const sendLive = (remoteId, uid, text, db = supabase) =>
  run(db, (c) => c.from('messages').insert({ chat_plan_id: remoteId, sender_id: uid, text: cut(text, 2000) }).select('id, created_at').single());

/* ───────── read ───────── */

/** Everything this person may see: plans, their join requests (sent, and received as host), names, chat messages. */
export async function fetchLive(uid, chatRemoteIds = [], db = supabase) {
  if (!db) return { ok: false, error: OFFLINE };
  const since = new Date(Date.now() - 6 * 3600 * 1000).toISOString();
  const plans = await run(db, (c) =>
    c.from('plans').select('*, plan_members(user_id, role)').in('status', ['upcoming', 'cancelled']).gte('starts_at', since).order('starts_at', { ascending: true }).limit(200),
  );
  if (!plans.ok) return plans;
  const requests = await run(db, (c) => c.from('join_requests').select('*').order('created_at', { ascending: false }).limit(500));
  if (!requests.ok) return requests;

  const ids = new Set();
  (plans.data || []).forEach((p) => {
    ids.add(p.host_id);
    (p.plan_members || []).forEach((m) => ids.add(m.user_id));
  });
  (requests.data || []).forEach((r) => ids.add(r.user_id));
  ids.delete(uid);
  const people = ids.size ? await run(db, (c) => c.from('profiles').select('id, name, area').in('id', [...ids].slice(0, 300))) : { ok: true, data: [] };

  const chats = chatRemoteIds.slice(0, 30);
  const messages = chats.length
    ? await run(db, (c) => c.from('messages').select('*').in('chat_plan_id', chats).order('created_at', { ascending: false }).limit(400))
    : { ok: true, data: [] };

  return { ok: true, plans: plans.data || [], requests: requests.data || [], profiles: people.ok ? people.data || [] : [], messages: messages.ok ? messages.data || [] : [] };
}

/* ───────── merge (pure) ───────── */

const time = (iso) => {
  const t = Date.parse(iso);
  return Number.isFinite(t) ? t : Date.now();
};

function ensureChat(s, p) {
  if (!p.chatId) p.chatId = `c-${p.id}`;
  if (!s.chats[p.chatId]) s.chats[p.chatId] = { id: p.chatId, planId: p.id, title: p.title, members: [], unread: 0, messages: [] };
  const c = s.chats[p.chatId];
  c.title = p.title;
  c.members = [...new Set([p.hostId, ...p.attendees])];
  return c;
}

/**
 * Fold server data into the app state `s` (mutated in place).
 * `h`: { venue(name, area) → { area, km, map }, cover(activity) → image, viewingChat, newId() }.
 * Returns what changed for this person, so the app can show a message:
 *   [{ type: 'accepted' | 'declined' | 'request' | 'message' | 'cancelled', planId, ... }]
 */
export function mergeLive(s, data, uid, h) {
  const events = [];
  const pid = (u) => (u === uid ? ME_ID : personKey(u));
  s.remotePeople = s.remotePeople || {};
  (data.profiles || []).forEach((p) => {
    if (p.id === uid) return;
    s.remotePeople[personKey(p.id)] = { id: personKey(p.id), name: cut(p.name, 60) || 'Member', area: p.area || '', avatar: null, remote: true };
  });

  /* plans */
  const byRemote = {};
  Object.values(s.plans).forEach((p) => {
    if (p.remoteId) byRemote[p.remoteId] = p;
  });
  const seen = new Set();
  const membersOf = {};
  (data.plans || []).forEach((row) => {
    seen.add(row.id);
    const members = Array.isArray(row.plan_members) ? row.plan_members : [];
    membersOf[row.id] = new Set(members.map((m) => m.user_id));
    const mine = row.host_id === uid;
    let p = byRemote[row.id];
    if (!p && row.status === 'cancelled') return;
    if (!p) {
      const id = planKey(row.id);
      p = { id, remoteId: row.id, remote: !mine, hostId: mine ? ME_ID : personKey(row.host_id), chatId: `c-${id}`, status: 'upcoming', createdAt: time(row.created_at) };
      s.plans[id] = p;
      byRemote[row.id] = p;
    }
    const v = h.venue(row.venue_name || '', row.area || '') || {};
    Object.assign(p, {
      title: row.title,
      activity: row.activity,
      start: time(row.starts_at),
      durationMin: row.duration_min,
      venue: row.venue_name || '',
      area: row.area || v.area || '',
      km: Number.isFinite(v.km) ? v.km : 2,
      map: v.map,
      capacity: Math.max(1, (Number(row.capacity) || 2) - 1),
      about: row.about || '',
      audience: row.audience,
      attendees: members.filter((m) => m.role !== 'host').map((m) => pid(m.user_id)),
      image: p.image || h.cover(row.activity),
    });
    delete p.pendingLive;
    if (p.remote) p.views = members.length;
    if (row.status === 'cancelled' && p.status !== 'cancelled') {
      p.status = 'cancelled';
      p.cancelReason = row.cancel_reason || '';
      if (p.remote && s.joins[p.id]) events.push({ type: 'cancelled', planId: p.id });
    }
    const involved = p.hostId === ME_ID || s.joins[p.id] === 'joined';
    if (involved || s.chats[p.chatId]) ensureChat(s, p);
  });
  // Plans from others that the server no longer lists (finished or removed) leave the feed, unless I am part of them.
  Object.values(s.plans).forEach((p) => {
    if (p.remote && !seen.has(p.remoteId) && !s.joins[p.id]) delete s.plans[p.id];
  });

  /* join requests */
  const listed = new Set();
  const drop = new Set();
  (data.requests || []).forEach((jr) => {
    const p = byRemote[jr.plan_id];
    if (!p || !s.plans[p.id]) return;
    listed.add(jr.id);
    const out = jr.user_id === uid;
    let r = s.requests.find((x) => x.remoteId === jr.id) || (out ? s.requests.find((x) => x.live && !x.remoteId && x.dir === 'out' && x.planId === p.id) : null);
    const isNew = !r;
    if (!r) {
      r = { id: `rq-${jr.id}`, planId: p.id, personId: out ? p.hostId : personKey(jr.user_id), message: jr.message || '', status: 'pending', dir: out ? 'out' : 'in', at: time(jr.created_at) };
      s.requests.unshift(r);
    }
    r.remoteId = jr.id;
    r.live = true;
    const before = isNew ? null : r.status;

    if (!out) {
      r.status = jr.status === 'waitlist' ? 'pending' : jr.status;
      if (isNew && r.status === 'pending' && p.status === 'upcoming') {
        s.notifications.unshift({ id: h.newId('n'), type: 'request', planId: p.id, personId: r.personId, at: Date.now(), read: false });
        events.push({ type: 'request', planId: p.id, personId: r.personId });
      }
      return;
    }

    const member = membersOf[jr.plan_id]?.has(uid);
    if (jr.status === 'accepted' && member) {
      r.status = 'accepted';
      if (s.joins[p.id] !== 'joined') {
        s.joins[p.id] = 'joined';
        const c = ensureChat(s, p);
        c.messages.push({ id: h.newId('m'), from: 'system', kind: 'system', text: 'Your request was accepted — say hi 👋', at: Date.now() });
        c.unread = (c.unread || 0) + 1;
        s.notifications.unshift({ id: h.newId('n'), type: 'accepted', planId: p.id, personId: p.hostId, at: Date.now(), read: false });
        events.push({ type: 'accepted', planId: p.id, chatId: c.id });
      }
    } else if (jr.status === 'accepted') {
      // Accepted earlier, but no longer a member: this person left the plan.
      drop.add(r.id);
      delete s.joins[p.id];
    } else if (jr.status === 'declined') {
      r.status = 'declined';
      if (s.joins[p.id]) {
        delete s.joins[p.id];
        if (before !== 'declined') events.push({ type: 'declined', planId: p.id });
      }
    } else {
      r.status = 'pending';
      s.joins[p.id] = 'pending';
    }
  });
  // A live request the server no longer has (withdrawn on another device). Brand-new ones get 30 s to arrive.
  s.requests.forEach((r) => {
    if (!r.live || !r.remoteId || listed.has(r.remoteId) || Date.now() - (r.at || 0) < 30000) return;
    drop.add(r.id);
    if (r.dir === 'out' && s.joins[r.planId] === 'pending') delete s.joins[r.planId];
  });
  if (drop.size) s.requests = s.requests.filter((r) => !drop.has(r.id));

  /* chat messages (oldest first) */
  const touched = new Set();
  [...(data.messages || [])].reverse().forEach((m) => {
    const p = byRemote[m.chat_plan_id];
    const c = p && s.chats[p.chatId];
    if (!c) return;
    const mid = `sm-${m.id}`;
    if (c.messages.some((x) => x.id === mid)) return;
    const from = m.kind === 'system' ? 'system' : pid(m.sender_id);
    if (from === ME_ID) {
      const local = c.messages.find((x) => x.from === ME_ID && x.live && !String(x.id).startsWith('sm-') && x.text === m.text);
      if (local) {
        local.id = mid;
        return;
      }
    }
    c.messages.push({ id: mid, from, text: m.text, at: time(m.created_at), ...(from === 'system' ? { kind: 'system' } : {}) });
    touched.add(c.id);
    if (from !== ME_ID && from !== 'system' && h.viewingChat !== c.id) {
      c.unread = (c.unread || 0) + 1;
      events.push({ type: 'message', planId: p.id, chatId: c.id, personId: from, text: m.text });
    }
  });
  touched.forEach((id) => s.chats[id].messages.sort((a, b) => (a.at || 0) - (b.at || 0)));

  return events;
}

/** Server ids of the plan chats this person is in (host or joined), for fetching messages. */
export function liveChatIds(s) {
  return Object.values(s.plans)
    .filter((p) => p.remoteId && p.status === 'upcoming' && (p.hostId === ME_ID || s.joins[p.id] === 'joined'))
    .map((p) => p.remoteId);
}
