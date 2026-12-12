import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ACTIVITIES, PEOPLE, REPLIES, resolveVenue } from '../data/catalog';
import { createSeed, defaultSettings, defaultUser, ME, seedAttendance, STATE_VERSION } from '../data/seed';
import { PROFILES } from '../data/profiles';
import { at, DAY, dayKey, daysFromToday, isWeekend, startOfDay } from '../lib/dates';
import { load, remove, save } from '../lib/storage';
import { createAccount, deleteAccountRecord, googleAccount, stateKeyFor, verifyLogin } from '../lib/accounts';
import { MAX_GALLERY_PHOTOS } from '../lib/photos';
import { deletePhoto } from '../lib/photoStore';
import * as live from '../lib/live';
import { firstName, haptic, pick, uid } from '../lib/utils';
import { useToast } from './ToastContext';

const SESSION_KEY = 'fryyday:session'; // id of the account that is logged in on this device
const keyFor = (state) => stateKeyFor(state.session?.accountId);
const StoreContext = createContext(null);

/* --------------------------------------------------------------------------
   State bootstrapping
   -------------------------------------------------------------------------- */

function freshState(keep = {}) {
  return {
    version: STATE_VERSION,
    session: { onboarded: false, loggedIn: false },
    user: defaultUser(),
    settings: defaultSettings(),
    ...createSeed(),
    votes: {},
    views: {},
    swipes: {},
    personVotes: {},
    remotePeople: {},
    ...keep,
  };
}

function parseDayKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

/** Demo data is relative to "today". When the app is opened on a later day, slide every timestamp forward. */
function rebase(state) {
  const today = dayKey();
  if (!state.seedDay || state.seedDay === today) return state;
  const delta = startOfDay().getTime() - parseDayKey(state.seedDay).getTime();
  const days = Math.round(delta / DAY);
  if (!days) return { ...state, seedDay: today };
  const shift = days * DAY;
  const s = structuredClone(state);
  Object.values(s.plans).forEach((p) => {
    p.start += shift;
    if (p.change) p.change.at += shift;
  });
  Object.values(s.chats).forEach((c) => c.messages.forEach((m) => (m.at += shift)));
  s.notifications.forEach((n) => (n.at += shift));
  s.requests.forEach((r) => (r.at += shift));
  s.invites.forEach((i) => (i.at += shift));
  s.seedDay = today;
  return s;
}

/** Load a saved state blob, or null when it is missing / from an older app version. */
function restore(key) {
  const saved = load(key, null);
  if (!saved || saved.version !== STATE_VERSION || !saved.plans || !saved.session) return null;
  try {
    // Older saves (before voting existed) have no `votes` map — add it without wiping the user's data.
    // Same for `views` (added later).
    return rebase({
      ...saved,
      user: { ...defaultUser(), ...saved.user, photos: Array.isArray(saved.user?.photos) ? saved.user.photos.filter((x) => typeof x === 'string').slice(0, MAX_GALLERY_PHOTOS) : [] },
      votes: saved.votes && typeof saved.votes === 'object' ? saved.votes : {},
      views: saved.views && typeof saved.views === 'object' ? saved.views : {},
      // Plan cards deck (added later): which cards were swiped.
      swipes: saved.swipes && typeof saved.swipes === 'object' ? saved.swipes : {},
      // People +1/-1 and meetup attendance (added later) — older saves get the demo history.
      personVotes: saved.personVotes && typeof saved.personVotes === 'object' ? saved.personVotes : {},
      attendance: saved.attendance && typeof saved.attendance === 'object' ? saved.attendance : seedAttendance(),
      // Names of real people from the server (added with live plans).
      remotePeople: saved.remotePeople && typeof saved.remotePeople === 'object' ? saved.remotePeople : {},
    });
  } catch {
    return null;
  }
}

function initState() {
  const accountId = load(SESSION_KEY, null);
  if (typeof accountId === 'string' && accountId) {
    const mine = restore(stateKeyFor(accountId));
    if (mine) return { ...mine, session: { ...mine.session, accountId, loggedIn: true } };
    remove(SESSION_KEY);
  }
  return restore(stateKeyFor(null)) || freshState();
}

/** Write a state blob to its own slot right now (used before switching accounts). */
function persist(state) {
  const key = keyFor(state);
  if (!save(key, state)) {
    // Storage full — drop the gallery first, then the profile photo, so the rest of the data is never lost.
    if (!save(key, { ...state, user: { ...state.user, photos: [] } })) save(key, { ...state, user: { ...state.user, photos: [], photo: null } });
  }
}

const sys = (text) => ({ id: uid('m'), from: 'system', kind: 'system', text, at: Date.now() });
const message = (from, text, extra = {}) => ({ id: uid('m'), from, text, at: Date.now(), ...extra });

// Replies for one-to-one chats (group chats use REPLIES).
const DM_REPLIES = [
  'Haha, love that 😄',
  'Sounds great! When are you free?',
  'Yes! This weekend works for me.',
  'Ooh, tell me more!',
  'That’s my favourite spot too ☕',
  'Let’s do it 🙌',
  'Perfect, see you there!',
  'Aw thank you! You seem fun too.',
];

/** Id of the one-to-one chat with a member. */
export const dmId = (personId) => `dm-${personId}`;

/* --------------------------------------------------------------------------
   Selectors (pure helpers — import and call with state)
   -------------------------------------------------------------------------- */

export function getPerson(state, id) {
  if (id === ME) {
    return {
      id: ME,
      name: state.user.name || 'You',
      avatar: state.user.photo,
      area: state.user.area,
      bio: state.user.bio,
      interests: state.user.interests,
      isMe: true,
    };
  }
  return PEOPLE[id] || state.remotePeople?.[id] || { id, name: 'Member', avatar: null };
}

/** Where a signed-up user should continue profile setup (resumes at the first unfinished step). */
export function setupPath(state) {
  const u = state.user || {};
  const hasName = !!u.name && u.name.trim().length >= 2;
  // setupStep is saved as each step is finished (1 = profile, 2 = interests, 3 = area).
  const step = Math.min(hasName ? Number(u.setupStep) || 2 : 1, 3);
  if (step <= 1) return '/setup/profile';
  if (step === 2 || !Array.isArray(u.interests) || u.interests.length < 3) return '/setup/interests';
  return '/setup/area';
}

/** Where the app should open for this session. */
export function homePath(state) {
  if (!state.session.loggedIn) return '/welcome';
  if (!state.session.onboarded) return setupPath(state);
  return '/home';
}

export function spotsLeft(plan) {
  return Math.max(0, plan.capacity - plan.attendees.length);
}

export function myRole(state, plan) {
  if (!plan) return 'none';
  if (plan.hostId === ME) return 'host';
  return state.joins[plan.id] || 'none';
}

export function isMine(state, plan) {
  const r = myRole(state, plan);
  return r === 'host' || r === 'joined';
}

export function myChats(state) {
  return Object.values(state.chats)
    .filter((c) => c.members.includes(ME))
    .sort((a, b) => (b.messages.at(-1)?.at || 0) - (a.messages.at(-1)?.at || 0));
}

export function inboxBadge(state) {
  const reqs = state.requests.filter((r) => r.dir === 'in' && r.status === 'pending').length;
  const unread = myChats(state).reduce((n, c) => n + (c.unread || 0), 0);
  return reqs + unread;
}

export function unreadNotifications(state) {
  return state.notifications.filter((n) => !n.read).length;
}

export function myUpcoming(state) {
  return Object.values(state.plans)
    .filter((p) => p.status === 'upcoming' && isMine(state, p))
    .sort((a, b) => a.start - b.start);
}

export function myPast(state) {
  return Object.values(state.plans)
    .filter((p) => p.status === 'past' && isMine(state, p))
    .sort((a, b) => b.start - a.start);
}

export function matchesWhen(plan, when) {
  const d = daysFromToday(plan.start);
  if (when === 'today') return d === 0;
  if (when === 'tomorrow') return d === 1;
  if (when === 'weekend') return d >= 0 && d <= 6 && isWeekend(plan.start);
  return d >= 0;
}

export function discoverPlans(state, { filter = 'all', when = 'any', q = '', sort = 'soon' } = {}) {
  if (state.user.city && state.user.city !== 'Hyderabad') return [];
  const query = q.trim().toLowerCase();
  return Object.values(state.plans)
    .filter((p) => p.status === 'upcoming')
    .filter((p) => !state.blocked.includes(p.hostId))
    .filter((p) => {
      if (!filter || filter === 'all') return true;
      if (filter === 'sports') return p.activity === 'sports' || p.activity === 'pickleball';
      return p.activity === filter;
    })
    .filter((p) => matchesWhen(p, when))
    .filter(
      (p) =>
        !query ||
        p.title.toLowerCase().includes(query) ||
        p.venue.toLowerCase().includes(query) ||
        p.area.toLowerCase().includes(query) ||
        (ACTIVITIES[p.activity]?.label || '').toLowerCase().includes(query),
    )
    .sort((a, b) => (sort === 'top' ? voteTally(state, b).score - voteTally(state, a).score : 0) || a.start - b.start);
}

/* ---------- voting ---------- */

/** Stable pseudo-random number for a plan id, so demo vote counts never jump between reloads. */
function hashId(id) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Votes from everyone else. New plans start at 0; demo plans get believable counts. */
export function baseVotes(plan) {
  if (Number.isFinite(plan.ups) || Number.isFinite(plan.downs)) return { ups: plan.ups || 0, downs: plan.downs || 0 };
  if (plan.hostId === ME) return { ups: 0, downs: 0 };
  const h = hashId(plan.id);
  return { ups: 8 + (h % 54), downs: (h >>> 8) % 7 };
}

export function myVote(state, planId) {
  const v = state.votes?.[planId];
  return v === 1 || v === -1 ? v : 0;
}

export function voteTally(state, plan) {
  const base = baseVotes(plan);
  const mine = myVote(state, plan.id);
  const ups = base.ups + (mine === 1 ? 1 : 0);
  const downs = base.downs + (mine === -1 ? 1 : 0);
  const total = ups + downs;
  return { ups, downs, score: ups - downs, mine, percent: total ? Math.round((ups / total) * 100) : 0 };
}

/* ---------- people: +1 / -1 and missed meetings ---------- */

/** Everything the app knows about how reliable and well-liked a person is. */
export function personStanding(state, personId) {
  const h = hashId(`person:${personId}`);
  const isMe = personId === ME;
  const baseUps = isMe ? 0 : 5 + (h % 38);
  const baseDowns = isMe ? 0 : (h >>> 8) % 4;
  const mine = state.personVotes?.[personId] === 1 ? 1 : state.personVotes?.[personId] === -1 ? -1 : 0;
  const ups = baseUps + (mine === 1 ? 1 : 0);
  const downs = baseDowns + (mine === -1 ? 1 : 0);

  let attended = isMe ? 0 : 2 + ((h >>> 4) % 14);
  const missedList = [];
  Object.entries(state.attendance || {}).forEach(([planId, rec]) => {
    const plan = state.plans[planId];
    const status = rec?.[personId];
    if (status === 'attended') attended += 1;
    if (status === 'missed' && plan) missedList.push({ planId, title: plan.title, at: plan.start, venue: plan.venue });
  });
  missedList.sort((a, b) => b.at - a.at);
  const total = attended + missedList.length;
  return {
    ups,
    downs,
    score: ups - downs,
    mine,
    attended,
    missed: missedList.length,
    missedList,
    showUp: total ? Math.round((attended / total) * 100) : 100,
  };
}

/* ---------- views ---------- */

/**
 * How many people have looked at a plan.
 * Demo plans get a stable believable count; your own new plans start at 0 and pick up
 * views over the first hours after publishing. Opening someone else's plan adds your view once.
 */
export function planViews(state, plan) {
  if (!plan) return 0;
  let base;
  if (Number.isFinite(plan.views)) base = plan.views;
  else if (plan.hostId === ME) {
    const mins = Math.max(0, (Date.now() - (plan.createdAt || Date.now())) / 60000);
    base = Math.min(480, Math.floor(Math.sqrt(mins) * 7));
  } else {
    const h = hashId(plan.id);
    base = 40 + ((h >>> 4) % 320);
  }
  const mine = plan.hostId !== ME && state.views?.[plan.id] ? 1 : 0;
  return base + mine;
}

export function formatViews(n) {
  if (n >= 1000) return `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k views`;
  return `${n} view${n === 1 ? '' : 's'}`;
}

export function chatForPlan(state, plan) {
  return plan?.chatId ? state.chats[plan.chatId] : null;
}

/* --------------------------------------------------------------------------
   Provider
   -------------------------------------------------------------------------- */

export function StoreProvider({ children }) {
  const toast = useToast();
  const [state, setState] = useState(initState);
  const [typing, setTyping] = useState({}); // chatId -> personId (not persisted)
  const stateRef = useRef(state);
  stateRef.current = state;
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const timers = useRef(new Set());
  const activeChat = useRef(null);

  /* Persist (debounced) */
  useEffect(() => {
    const t = setTimeout(() => persist(state), 250);
    return () => clearTimeout(t);
  }, [state]);

  useEffect(() => {
    const set = timers.current;
    return () => {
      set.forEach((t) => clearTimeout(t));
      set.clear();
    };
  }, []);

  const set = useCallback((mutate) => {
    setState((prev) => {
      const next = structuredClone(prev);
      mutate(next);
      return next;
    });
  }, []);

  const schedule = useCallback((fn, ms) => {
    const t = setTimeout(() => {
      timers.current.delete(t);
      fn();
    }, ms);
    timers.current.add(t);
  }, []);

  const notify = useCallback((t) => toastRef.current.show(t), []);

  const clearTimers = useCallback(() => {
    timers.current.forEach((t) => clearTimeout(t));
    timers.current.clear();
    setTyping({});
  }, []);

  /* ---------- simulated "other people" ---------- */

  const incomingMessage = useCallback(
    (chatId, from, text) => {
      const chat = stateRef.current.chats[chatId];
      if (!chat) return;
      const viewing = activeChat.current === chatId;
      set((s) => {
        const c = s.chats[chatId];
        if (!c) return;
        c.messages.push(message(from, text));
        if (!viewing) c.unread = (c.unread || 0) + 1;
      });
      if (!viewing && stateRef.current.settings.notifications.messages) {
        const p = getPerson(stateRef.current, from);
        notify({ title: chat.direct ? firstName(p.name) : `${firstName(p.name)} · ${chat.title}`, body: text, avatar: p.avatar, icon: 'chat', to: `/chat/${chatId}` });
      }
    },
    [set, notify],
  );

  const simulateReply = useCallback(
    (chatId, delay = 1300) => {
      const chat = stateRef.current.chats[chatId];
      if (!chat) return;
      const others = chat.members.filter((m) => m !== ME && !stateRef.current.blocked.includes(m));
      if (!others.length) return;
      const who = pick(others);
      schedule(() => setTyping((t) => ({ ...t, [chatId]: who })), delay);
      schedule(() => {
        setTyping((t) => {
          const n = { ...t };
          delete n[chatId];
          return n;
        });
        incomingMessage(chatId, who, pick(chat.direct ? DM_REPLIES : REPLIES));
      }, delay + 2100);
    },
    [schedule, incomingMessage],
  );

  const approveMyRequest = useCallback(
    (planId, reqId) => {
      const s0 = stateRef.current;
      if (s0.joins[planId] !== 'pending') return;
      const plan = s0.plans[planId];
      if (!plan) return;
      const host = getPerson(s0, plan.hostId);
      const chatId = plan.chatId || `c-${planId}`;
      set((s) => {
        const pl = s.plans[planId];
        s.joins[planId] = 'joined';
        const req = s.requests.find((r) => r.id === reqId);
        if (req) req.status = 'accepted';
        if (!pl.attendees.includes(ME)) pl.attendees.push(ME);
        pl.chatId = chatId;
        if (!s.chats[chatId]) {
          s.chats[chatId] = {
            id: chatId,
            planId,
            title: pl.title,
            members: [pl.hostId, ...pl.attendees.filter((a) => a !== ME)],
            unread: 0,
            messages: [message(pl.hostId, `Hey everyone! Excited for ${pl.title} 🙌`, { at: Date.now() - 60000 })],
          };
        }
        const c = s.chats[chatId];
        if (!c.members.includes(ME)) c.members.push(ME);
        c.messages.push(sys(`${firstName(host.name)} accepted your request — say hi 👋`));
        c.unread = (c.unread || 0) + 1;
        s.notifications.unshift({ id: uid('n'), type: 'accepted', planId, personId: pl.hostId, at: Date.now(), read: false });
      });
      haptic(18);
      notify({
        title: 'You’re in!',
        body: `${firstName(host.name)} accepted your request.`,
        avatar: host.avatar,
        icon: 'check',
        to: `/chat/${chatId}`,
      });
    },
    [set, notify],
  );

  const incomingRequest = useCallback(
    (planId, personId, text) => {
      const s0 = stateRef.current;
      const plan = s0.plans[planId];
      if (!plan || plan.status !== 'upcoming') return;
      if (s0.requests.some((r) => r.planId === planId && r.personId === personId)) return;
      const person = getPerson(s0, personId);
      set((s) => {
        s.requests.unshift({ id: uid('r'), planId, personId, message: text, status: 'pending', dir: 'in', at: Date.now() });
        s.notifications.unshift({ id: uid('n'), type: 'request', planId, personId, at: Date.now(), read: false });
      });
      if (s0.settings.notifications.requests) {
        notify({ title: `${firstName(person.name)} wants to join`, body: plan.title, avatar: person.avatar, icon: 'user', to: '/inbox' });
      }
    },
    [set, notify],
  );

  /* Resume pending join requests after a reload. */
  useEffect(() => {
    if (!stateRef.current.session.loggedIn) return;
    stateRef.current.requests
      .filter((r) => r.dir === 'out' && r.status === 'pending' && !r.live) // live requests are answered by the real host
      .forEach((r, i) => schedule(() => approveMyRequest(r.planId, r.id), 2500 + i * 1500));
    // run on mount and whenever a different account logs in
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.session.accountId]);

  /* ---------- live (Supabase): plans, join requests and plan chats shared with everyone ---------- */

  const syncing = useRef(false);
  const publishing = useRef(new Set());
  const firstSync = useRef(true);
  const profileSent = useRef('');
  const liveEvents = useRef([]);

  /** Runs `work(serverUserId)` once this device has a server session. Never throws. */
  const withLive = useCallback(async (work) => {
    if (!live.liveEnabled) return { ok: false, error: 'The server is not connected yet.' };
    const u = await live.ensureSession(stateRef.current.session.accountId);
    if (!u) return { ok: false, error: 'No connection. Check your internet and try again.' };
    return work(u);
  }, []);

  const sendProfile = useCallback(async (u) => {
    const me = stateRef.current.user;
    const sig = `${u}|${me.name}|${me.city}|${me.area}`;
    if (profileSent.current === sig) return;
    const res = await live.pushProfile(u, me);
    if (res.ok) profileSent.current = sig;
  }, []);

  /** Put one of my plans on the server so everyone can see it. */
  const publishLive = useCallback(
    async (plan) => {
      if (!live.liveEnabled || !plan || plan.remoteId || publishing.current.has(plan.id)) return null;
      publishing.current.add(plan.id);
      const res = await withLive(async (u) => {
        await sendProfile(u);
        return live.publishPlan(u, plan, stateRef.current.user.city);
      });
      publishing.current.delete(plan.id);
      if (res.ok && res.data?.id) {
        set((s) => {
          const p = s.plans[plan.id];
          if (p) {
            p.remoteId = res.data.id;
            delete p.pendingLive;
          }
        });
      }
      return res;
    },
    [set, withLive, sendProfile],
  );

  const showLiveEvents = useCallback(
    (quiet) => {
      const events = liveEvents.current;
      liveEvents.current = [];
      const s = stateRef.current;
      let shown = 0;
      events.forEach((e) => {
        if (shown >= 2) return;
        const plan = s.plans[e.planId];
        if (!plan) return;
        if (e.type === 'accepted') {
          haptic(18);
          notify({ title: 'You’re in!', body: `${firstName(getPerson(s, plan.hostId).name)} accepted your request.`, icon: 'check', to: `/chat/${e.chatId}` });
        } else if (e.type === 'declined') {
          notify({ title: 'Request declined', body: plan.title, icon: 'alert' });
        } else if (e.type === 'cancelled') {
          notify({ title: 'Plan cancelled', body: plan.title, icon: 'alert' });
        } else if (e.type === 'request' && s.settings.notifications.requests) {
          notify({ title: `${firstName(getPerson(s, e.personId).name)} wants to join`, body: plan.title, icon: 'user', to: '/inbox' });
        } else if (e.type === 'message' && !quiet && s.settings.notifications.messages) {
          notify({ title: `${firstName(getPerson(s, e.personId).name)} · ${plan.title}`, body: e.text, icon: 'chat', to: `/chat/${e.chatId}` });
        } else return;
        shown += 1;
      });
    },
    [notify],
  );

  /** Pull everyone's plans, my requests and my chats from the server, and retry anything of mine not yet published. */
  const syncLive = useCallback(async () => {
    const s0 = stateRef.current;
    if (!live.liveEnabled || syncing.current || !s0.session.loggedIn || !s0.session.onboarded) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
    syncing.current = true;
    try {
      const u = await live.ensureSession(s0.session.accountId);
      if (!u) return;
      await sendProfile(u);
      const waiting = Object.values(stateRef.current.plans).filter((p) => p.hostId === ME && p.pendingLive && !p.remoteId && p.status === 'upcoming' && p.start > Date.now());
      for (const p of waiting) await publishLive(p);
      const data = await live.fetchLive(u, live.liveChatIds(stateRef.current));
      // A plan being published right now would be merged twice; the next round picks everything up.
      if (!data.ok || publishing.current.size) return;
      const quiet = firstSync.current;
      firstSync.current = false;
      set((s) => {
        liveEvents.current = live.mergeLive(s, data, u, {
          venue: resolveVenue,
          cover: (activity) => (ACTIVITIES[activity] || ACTIVITIES.coffee).cover,
          viewingChat: activeChat.current,
          newId: uid,
        });
      });
      schedule(() => showLiveEvents(quiet), 120);
    } finally {
      syncing.current = false;
    }
  }, [set, schedule, sendProfile, publishLive, showLiveEvents]);

  useEffect(() => {
    if (!live.liveEnabled || !state.session.loggedIn || !state.session.onboarded) return undefined;
    firstSync.current = true;
    syncLive();
    const timer = setInterval(() => {
      if (document.visibilityState !== 'hidden') syncLive();
    }, 20000);
    const wake = () => syncLive();
    window.addEventListener('focus', wake);
    window.addEventListener('online', wake);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', wake);
      window.removeEventListener('online', wake);
    };
  }, [state.session.loggedIn, state.session.onboarded, state.session.accountId, syncLive]);

  /* ---------- public API ---------- */

  const api = useMemo(
    () => ({
      /* session & profile */
      startSession(phone) {
        set((s) => {
          s.session.loggedIn = true;
          if (phone) s.user.phone = phone;
        });
      },
      completeOnboarding() {
        set((s) => {
          s.session.onboarded = true;
          s.session.loggedIn = true;
        });
      },
      updateUser(fields) {
        set((s) => {
          Object.assign(s.user, fields);
        });
      },
      setSetting(key, value) {
        set((s) => {
          s.settings[key] = value;
        });
      },
      setNotificationSetting(key, value) {
        set((s) => {
          s.settings.notifications[key] = value;
        });
      },
      /** Create an account on this device. Returns { ok } or { ok: false, field, error }. */
      signUp(phone, password) {
        const res = createAccount(phone, password);
        if (!res.ok) return res;
        persist(stateRef.current);
        clearTimers();
        const next = freshState({
          session: { loggedIn: true, onboarded: false, accountId: res.account.id },
          user: { ...defaultUser(), phone },
        });
        save(SESSION_KEY, res.account.id);
        persist(next);
        setState(next);
        return { ok: true, onboarded: false };
      },
      /** Log in with phone + password. Returns { ok, onboarded } or { ok: false, field, error }. */
      logIn(phone, password) {
        const res = verifyLogin(phone, password);
        if (!res.ok) return res;
        const id = res.account.id;
        persist(stateRef.current);
        clearTimers();
        const saved = restore(stateKeyFor(id));
        const next = saved
          ? { ...saved, session: { ...saved.session, loggedIn: true, accountId: id } }
          : freshState({ session: { loggedIn: true, onboarded: false, accountId: id }, user: { ...defaultUser(), phone } });
        save(SESSION_KEY, id);
        setState(next);
        return { ok: true, onboarded: !!next.session.onboarded, name: next.user.name, setupPath: setupPath(next) };
      },
      /** Sign in (or sign up) with a verified Google identity { sub, email, name }. */
      googleSignIn(profile) {
        const res = googleAccount(profile);
        if (!res.ok) return res;
        const id = res.account.id;
        persist(stateRef.current);
        clearTimers();
        const saved = res.isNew ? null : restore(stateKeyFor(id));
        const next = saved
          ? { ...saved, session: { ...saved.session, loggedIn: true, accountId: id } }
          : freshState({
              session: { loggedIn: true, onboarded: false, accountId: id },
              user: { ...defaultUser(), name: (profile.name || '').trim().slice(0, 40), email: profile.email || '' },
            });
        save(SESSION_KEY, id);
        persist(next);
        setState(next);
        return { ok: true, isNew: !saved, onboarded: !!next.session.onboarded, name: next.user.name, setupPath: setupPath(next) };
      },
      /** Add real photos (data URLs) to your gallery — up to MAX_GALLERY_PHOTOS. */
      addGalleryPhotos(list) {
        set((s) => {
          const cur = Array.isArray(s.user.photos) ? s.user.photos : [];
          s.user.photos = [...cur, ...list].slice(0, MAX_GALLERY_PHOTOS);
        });
      },
      removeGalleryPhoto(index) {
        deletePhoto((stateRef.current.user.photos || [])[index]);
        set((s) => {
          s.user.photos = (s.user.photos || []).filter((_, i) => i !== index);
        });
      },
      logout() {
        live.endSession();
        const cur = stateRef.current;
        if (!cur.session.accountId) {
          set((s) => {
            s.session.loggedIn = false;
          });
          return;
        }
        persist({ ...cur, draft: null });
        clearTimers();
        remove(SESSION_KEY);
        // Back to the signed-out "guest" slot (keeps any older pre-accounts data on this device intact).
        const guest = restore(stateKeyFor(null));
        setState(guest ? { ...guest, session: { onboarded: false, loggedIn: false } } : freshState());
      },
      deleteAccount() {
        clearTimers();
        const id = stateRef.current.session.accountId;
        if (id) {
          deleteAccountRecord(id);
          remove(SESSION_KEY);
        } else {
          remove(stateKeyFor(null));
        }
        setState(freshState());
      },
      resetDemo() {
        timers.current.forEach((t) => clearTimeout(t));
        timers.current.clear();
        setState((prev) => freshState({ session: prev.session, user: prev.user, settings: prev.settings }));
      },

      /* plans */
      toggleSave(planId) {
        const saved = stateRef.current.saved.includes(planId);
        set((s) => {
          s.saved = saved ? s.saved.filter((x) => x !== planId) : [planId, ...s.saved];
        });
        return !saved;
      },
      requestJoin(planId, text) {
        const plan = stateRef.current.plans[planId];
        if (!plan) return 'missing';
        const reqId = uid('r');
        // Someone else's live plan: the request goes to the real host and waits for their answer.
        if (plan.remoteId && plan.hostId !== ME) {
          set((s) => {
            s.joins[planId] = 'pending';
            s.requests.unshift({ id: reqId, planId, personId: plan.hostId, message: text, status: 'pending', dir: 'out', at: Date.now(), live: true });
          });
          withLive((u) => live.joinLive(plan.remoteId, u, text)).then((res) => {
            if (res.ok) {
              set((s) => {
                const r = s.requests.find((x) => x.id === reqId);
                if (r && res.data?.id) r.remoteId = res.data.id;
              });
              return;
            }
            set((s) => {
              delete s.joins[planId];
              s.requests = s.requests.filter((x) => x.id !== reqId);
            });
            notify({ title: 'Couldn’t send your request', body: res.error, icon: 'alert', tone: 'danger' });
          });
          return 'pending';
        }
        if (spotsLeft(plan) <= 0) {
          set((s) => {
            s.joins[planId] = 'waitlist';
            s.waitlist[planId] = 2;
            s.requests.unshift({ id: reqId, planId, personId: plan.hostId, message: text, status: 'waitlist', dir: 'out', at: Date.now() });
          });
          return 'waitlist';
        }
        set((s) => {
          s.joins[planId] = 'pending';
          s.requests.unshift({ id: reqId, planId, personId: plan.hostId, message: text, status: 'pending', dir: 'out', at: Date.now() });
        });
        schedule(() => approveMyRequest(planId, reqId), 3800);
        return 'pending';
      },
      cancelRequest(planId) {
        const livePlan = stateRef.current.plans[planId];
        if (livePlan?.remoteId && livePlan.hostId !== ME) withLive((u) => live.withdrawLive(livePlan.remoteId, u));
        set((s) => {
          delete s.joins[planId];
          s.requests = s.requests.filter((r) => !(r.dir === 'out' && r.planId === planId && r.status === 'pending'));
        });
      },
      leavePlan(planId) {
        const livePlan = stateRef.current.plans[planId];
        if (livePlan?.remoteId && livePlan.hostId !== ME) withLive((u) => live.leaveLive(livePlan.remoteId, u));
        set((s) => {
          const pl = s.plans[planId];
          delete s.joins[planId];
          if (pl) {
            pl.attendees = pl.attendees.filter((a) => a !== ME);
            const c = pl.chatId && s.chats[pl.chatId];
            if (c) {
              c.members = c.members.filter((m) => m !== ME);
              c.messages.push(sys(`${firstName(s.user.name || 'A member')} left the plan`));
            }
          }
          s.requests = s.requests.filter((r) => !(r.dir === 'out' && r.planId === planId));
          delete s.checkins[planId];
        });
      },
      leaveWaitlist(planId) {
        set((s) => {
          delete s.joins[planId];
          delete s.waitlist[planId];
          s.requests = s.requests.filter((r) => !(r.dir === 'out' && r.planId === planId));
        });
      },
      acceptInvite(inviteId) {
        const inv = stateRef.current.invites.find((i) => i.id === inviteId);
        if (!inv) return null;
        const plan = stateRef.current.plans[inv.planId];
        const chatId = plan.chatId || `c-${plan.id}`;
        set((s) => {
          const i = s.invites.find((x) => x.id === inviteId);
          i.status = 'accepted';
          const pl = s.plans[i.planId];
          s.joins[pl.id] = 'joined';
          if (!pl.attendees.includes(ME)) pl.attendees.push(ME);
          pl.chatId = chatId;
          if (!s.chats[chatId]) {
            s.chats[chatId] = {
              id: chatId,
              planId: pl.id,
              title: pl.title,
              members: [pl.hostId, ...pl.attendees.filter((a) => a !== ME)],
              unread: 0,
              messages: [message(pl.hostId, `So glad you can make it! 🍿`, { at: Date.now() - 60000 })],
            };
          }
          const c = s.chats[chatId];
          if (!c.members.includes(ME)) c.members.push(ME);
          c.messages.push(sys(`${firstName(s.user.name || 'You')} joined via invite`));
        });
        haptic(18);
        return plan.id;
      },
      declineInvite(inviteId) {
        set((s) => {
          const i = s.invites.find((x) => x.id === inviteId);
          if (i) i.status = 'declined';
        });
      },
      respondRequest(reqId, accept) {
        const s0 = stateRef.current;
        const r = s0.requests.find((x) => x.id === reqId);
        if (!r) return false;
        const plan = s0.plans[r.planId];
        const person = getPerson(s0, r.personId);
        if (accept && plan && spotsLeft(plan) <= 0) {
          notify({ title: 'This plan is full', body: 'Add an open spot before accepting.', icon: 'alert', tone: 'danger' });
          return false;
        }
        set((s) => {
          const req = s.requests.find((x) => x.id === reqId);
          req.status = accept ? 'accepted' : 'declined';
          if (!accept) return;
          const pl = s.plans[req.planId];
          if (!pl) return;
          if (!pl.attendees.includes(req.personId)) pl.attendees.push(req.personId);
          const chatId = pl.chatId || `c-${pl.id}`;
          pl.chatId = chatId;
          if (!s.chats[chatId]) {
            s.chats[chatId] = { id: chatId, planId: pl.id, title: pl.title, members: [ME], unread: 0, messages: [] };
          }
          const c = s.chats[chatId];
          if (!c.members.includes(req.personId)) c.members.push(req.personId);
          c.messages.push(sys(`${firstName(person.name)} joined the plan`));
        });
        if (r.remoteId) {
          withLive(() => live.decideLive(r.remoteId, accept)).then((res) => {
            if (!res.ok) notify({ title: 'Couldn’t save that', body: res.error, icon: 'alert', tone: 'danger' });
            syncLive();
          });
        }
        if (accept) {
          haptic(18);
          notify({
            title: `${firstName(person.name)} is in!`,
            body: `Group chat is open for ${plan.title}.`,
            avatar: person.avatar,
            icon: 'check',
            to: `/chat/${plan.chatId || `c-${plan.id}`}`,
          });
          if (!r.remoteId) schedule(() => incomingMessage(plan.chatId || `c-${plan.id}`, r.personId, 'Thanks for having me! 😊'), 2600);
        }
        return true;
      },
      setDraft(draft) {
        set((s) => {
          s.draft = draft;
        });
      },
      clearDraft() {
        set((s) => {
          s.draft = null;
        });
      },
      createPlan(draft) {
        const id = uid('p');
        const chatId = `c-${id}`;
        const v = resolveVenue(draft.venue, draft.venueArea || stateRef.current.user.area || 'Jubilee Hills');
        const act = ACTIVITIES[draft.activity] || ACTIVITIES.coffee;
        const plan = {
          id,
          title: draft.title.trim() || act.defaultTitle,
          activity: draft.activity,
          hostId: ME,
          start: at(draft.dayOffset, draft.time),
          durationMin: 90,
          venue: v.name,
          area: v.area,
          km: v.km,
          map: v.map,
          capacity: draft.spots,
          attendees: [],
          image: act.cover,
          about: draft.about?.trim() || act.defaultAbout,
          chatId,
          status: 'upcoming',
          audience: draft.audience,
          createdAt: Date.now(),
          ...(live.liveEnabled ? { pendingLive: true } : {}),
        };
        set((s) => {
          s.plans[id] = plan;
          s.chats[chatId] = {
            id: chatId,
            planId: id,
            title: plan.title,
            members: [ME],
            unread: 0,
            messages: [sys('You created this plan. Requests will appear in your inbox.')],
          };
          s.draft = null;
        });
        if (live.liveEnabled) {
          // Real plan: publish it for everyone; real people ask to join.
          publishLive(plan).then((res) => {
            if (res && !res.ok) notify({ title: 'Saved on this device for now', body: 'We’ll publish your plan for everyone as soon as the connection is back.', icon: 'alert' });
          });
        } else {
          schedule(() => incomingRequest(id, 'rahul', 'Would love to join you!'), 7000);
          schedule(() => incomingRequest(id, 'meera', 'Count me in! 😊'), 16000);
        }
        return id;
      },
      updatePlan(planId, changes) {
        const before = stateRef.current.plans[planId];
        if (!before) return 0;
        const parts = [];
        if (changes.venue && changes.venue !== before.venue) parts.push(`venue → ${changes.venue}`);
        if (changes.start && changes.start !== before.start) parts.push('time updated');
        if (changes.capacity && changes.capacity !== before.capacity) parts.push(`${changes.capacity} spots`);
        set((s) => {
          const pl = s.plans[planId];
          const v = changes.venue ? resolveVenue(changes.venue, pl.area) : null;
          if (changes.venue && changes.venue !== pl.venue) {
            pl.change = { field: 'venue', from: pl.venue, to: changes.venue, at: Date.now() };
          } else if (changes.start && changes.start !== pl.start) {
            pl.change = { field: 'time', from: pl.start, to: changes.start, at: Date.now() };
          }
          Object.assign(pl, changes);
          if (v) Object.assign(pl, { area: v.area, km: v.km, map: v.map });
          const c = pl.chatId && s.chats[pl.chatId];
          if (c && parts.length) c.messages.push(sys(`Plan updated: ${parts.join(', ')}`));
        });
        if (before.remoteId) {
          schedule(() => {
            const p = stateRef.current.plans[planId];
            if (!p) return;
            withLive(() => live.updateLivePlan(p.remoteId, p, stateRef.current.user.city)).then((res) => {
              if (!res.ok) notify({ title: 'Couldn’t update the plan online', body: res.error, icon: 'alert', tone: 'danger' });
            });
          }, 80);
        }
        return before.attendees.length;
      },
      cancelPlan(planId, reason) {
        const livePlan = stateRef.current.plans[planId];
        if (livePlan?.remoteId && livePlan.hostId === ME) {
          withLive(() => live.cancelLivePlan(livePlan.remoteId, reason)).then((res) => {
            if (!res.ok) notify({ title: 'Couldn’t cancel the plan online', body: res.error, icon: 'alert', tone: 'danger' });
          });
        }
        set((s) => {
          const pl = s.plans[planId];
          if (!pl) return;
          pl.status = 'cancelled';
          pl.cancelReason = reason || '';
          const c = pl.chatId && s.chats[pl.chatId];
          if (c) c.messages.push(sys(`Plan cancelled${reason ? ` — ${reason}` : ''}`));
          s.requests.forEach((r) => {
            if (r.planId === planId && r.status === 'pending') r.status = 'declined';
          });
        });
        haptic(12);
      },
      checkIn(planId) {
        set((s) => {
          s.checkins[planId] = Date.now();
          const pl = s.plans[planId];
          const c = pl?.chatId && s.chats[pl.chatId];
          if (c) c.messages.push(sys(`${firstName(s.user.name || 'You')} checked in 📍`));
        });
        haptic(24);
      },
      undoCheckIn(planId) {
        set((s) => {
          delete s.checkins[planId];
        });
      },
      submitReview(planId, review) {
        set((s) => {
          s.reviews[planId] = { ...review, at: Date.now() };
          s.notifications.forEach((n) => {
            if (n.type === 'review' && n.planId === planId) n.read = true;
          });
        });
      },

      /* voting — dir is 1 (up) or -1 (down); tapping the same arrow again removes the vote */
      vote(planId, dir) {
        const s0 = stateRef.current;
        const plan = s0.plans[planId];
        if (!plan || (dir !== 1 && dir !== -1)) return 0;
        if (plan.hostId === ME) return myVote(s0, planId);
        const next = myVote(s0, planId) === dir ? 0 : dir;
        set((s) => {
          if (!s.votes) s.votes = {};
          if (next) s.votes[planId] = next;
          else delete s.votes[planId];
        });
        haptic(next ? 10 : 6);
        return next;
      },

      /* people — +1 (dir 1) or -1 (dir -1); tapping the same one again removes it */
      votePerson(personId, dir) {
        const s0 = stateRef.current;
        if (personId === ME || (dir !== 1 && dir !== -1)) return 0;
        const next = s0.personVotes?.[personId] === dir ? 0 : dir;
        set((s) => {
          if (!s.personVotes) s.personVotes = {};
          if (next) s.personVotes[personId] = next;
          else delete s.personVotes[personId];
        });
        haptic(next ? 10 : 6);
        return next;
      },

      /* attendance — only the host, once the plan has started. status: 'attended' | 'missed' | null (clear) */
      markAttendance(planId, personId, status) {
        const s0 = stateRef.current;
        const plan = s0.plans[planId];
        if (!plan || plan.hostId !== ME || !plan.attendees.includes(personId)) return false;
        if (plan.status !== 'past' && plan.start > Date.now()) return false;
        set((s) => {
          if (!s.attendance) s.attendance = {};
          if (!s.attendance[planId]) s.attendance[planId] = {};
          if (status === 'attended' || status === 'missed') s.attendance[planId][personId] = status;
          else delete s.attendance[planId][personId];
        });
        haptic(8);
        return true;
      },

      /* views — counts once per person per plan; hosts don't add views to their own plans */
      recordView(planId) {
        const s0 = stateRef.current;
        const plan = s0.plans[planId];
        if (!plan || plan.hostId === ME || s0.views?.[planId]) return;
        set((s) => {
          if (!s.views) s.views = {};
          s.views[planId] = Date.now();
        });
      },

      /* plan cards deck (Discover) */
      /** Remember that a card was swiped (key is "plan:<id>"). */
      swipe(cardKey, dir) {
        set((s) => {
          if (!s.swipes) s.swipes = {};
          s.swipes[cardKey] = dir;
        });
        haptic(dir === 'join' ? 14 : 8);
      },
      undoSwipe(cardKey) {
        set((s) => {
          if (s.swipes) delete s.swipes[cardKey];
        });
      },
      resetSwipes() {
        set((s) => {
          s.swipes = {};
        });
      },
      /** Open (or create) the one-to-one chat with a member. Returns the chat id. */
      openDirectChat(personId) {
        const chatId = dmId(personId);
        if (stateRef.current.chats[chatId]) return chatId;
        const person = getPerson(stateRef.current, personId);
        set((s) => {
          if (s.chats[chatId]) return;
          s.chats[chatId] = {
            id: chatId,
            direct: personId,
            title: person.name,
            members: [personId, ME],
            unread: 0,
            messages: [sys(`Say hi to ${firstName(person.name)} 👋`)],
          };
        });
        // Friendly members say hello first a moment later.
        const hello = PROFILES[personId];
        if (hello?.icebreaker && hello.likesYou) {
          schedule(() => setTyping((t) => ({ ...t, [chatId]: personId })), 1500);
          schedule(() => {
            setTyping((t) => {
              const n = { ...t };
              delete n[chatId];
              return n;
            });
            const c = stateRef.current.chats[chatId];
            if (c && !c.messages.some((m) => m.from === personId) && !stateRef.current.blocked.includes(personId)) incomingMessage(chatId, personId, hello.icebreaker);
          }, 3600);
        }
        return chatId;
      },

      /* chat */
      setActiveChat(chatId) {
        activeChat.current = chatId;
      },
      sendMessage(chatId, text, extra = {}) {
        const id = uid('m');
        // Chat of a live plan: the message goes to the real members (no simulated replies).
        const liveChat = stateRef.current.chats[chatId];
        const livePlan = liveChat?.planId ? stateRef.current.plans[liveChat.planId] : null;
        if (livePlan?.remoteId) {
          set((s) => {
            const c = s.chats[chatId];
            if (c) c.messages.push({ id, from: ME, text, at: Date.now(), status: 'sent', live: true, ...extra });
          });
          withLive((u) => live.sendLive(livePlan.remoteId, u, text)).then((res) => {
            if (!res.ok) {
              notify({ title: 'Message not sent', body: res.error, icon: 'alert', tone: 'danger' });
              return;
            }
            set((s) => {
              const c = s.chats[chatId];
              const m = c?.messages.find((x) => x.id === id);
              if (!m || !res.data?.id) return;
              const serverId = `sm-${res.data.id}`;
              if (c.messages.some((x) => x.id === serverId)) c.messages = c.messages.filter((x) => x.id !== id);
              else m.id = serverId;
            });
          });
          return;
        }
        set((s) => {
          const c = s.chats[chatId];
          if (!c) return;
          c.messages.push({ id, from: ME, text, at: Date.now(), status: 'sent', ...extra });
        });
        schedule(
          () =>
            set((s) => {
              const m = s.chats[chatId]?.messages.find((x) => x.id === id);
              if (m) m.status = 'read';
            }),
          1100,
        );
        simulateReply(chatId);
      },
      markChatRead(chatId) {
        if (!stateRef.current.chats[chatId]?.unread) return;
        set((s) => {
          if (s.chats[chatId]) s.chats[chatId].unread = 0;
          s.notifications.forEach((n) => {
            if (n.type === 'message' && n.chatId === chatId) n.read = true;
          });
        });
      },

      /* notifications */
      markAllRead() {
        if (!stateRef.current.notifications.some((n) => !n.read)) return;
        set((s) => {
          s.notifications.forEach((n) => (n.read = true));
        });
      },
      clearNotification(id) {
        set((s) => {
          s.notifications = s.notifications.filter((n) => n.id !== id);
        });
      },

      /* social */
      sendFriendRequest(personId) {
        set((s) => {
          if (!s.sentFriendRequests.includes(personId)) s.sentFriendRequests.push(personId);
        });
        schedule(() => {
          const p = getPerson(stateRef.current, personId);
          set((s) => {
            s.sentFriendRequests = s.sentFriendRequests.filter((x) => x !== personId);
            if (!s.friends.includes(personId)) s.friends.push(personId);
          });
          notify({ title: `${firstName(p.name)} accepted`, body: 'You’re now friends on Fryyday.', avatar: p.avatar, icon: 'heart', to: '/friends' });
        }, 4200);
      },
      acceptFriend(personId) {
        set((s) => {
          s.friendRequests = s.friendRequests.filter((x) => x !== personId);
          if (!s.friends.includes(personId)) s.friends.push(personId);
        });
        haptic(14);
      },
      ignoreFriend(personId) {
        set((s) => {
          s.friendRequests = s.friendRequests.filter((x) => x !== personId);
        });
      },
      removeFriend(personId) {
        set((s) => {
          s.friends = s.friends.filter((x) => x !== personId);
        });
      },
      invite(planId, personId) {
        set((s) => {
          const list = s.invited[planId] || [];
          if (!list.includes(personId)) s.invited[planId] = [...list, personId];
        });
        haptic(10);
      },
      block(personId) {
        set((s) => {
          if (!s.blocked.includes(personId)) s.blocked.push(personId);
          s.friends = s.friends.filter((x) => x !== personId);
        });
      },
      unblock(personId) {
        set((s) => {
          s.blocked = s.blocked.filter((x) => x !== personId);
        });
      },
      report(payload) {
        set((s) => {
          s.reports.push({ id: uid('rep'), at: Date.now(), ...payload });
          if (payload.block && payload.personId && !s.blocked.includes(payload.personId)) {
            s.blocked.push(payload.personId);
            s.friends = s.friends.filter((x) => x !== payload.personId);
          }
        });
      },
      setCity(city) {
        set((s) => {
          s.user.city = city;
        });
      },
    }),
    [set, schedule, notify, clearTimers, approveMyRequest, incomingRequest, incomingMessage, simulateReply, withLive, publishLive, syncLive],
  );

  const value = useMemo(() => ({ state, typing, ...api }), [state, typing, api]);
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside <StoreProvider>');
  return ctx;
}

export { ME };
