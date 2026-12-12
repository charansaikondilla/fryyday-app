import { describe, expect, it, vi } from 'vitest';
import * as be from '../src/lib/backend';

/** A fake Supabase client: records every call and answers with `reply` ({ data, error }). */
function fakeDb(reply = { data: null, error: null }) {
  const calls = [];
  const builder = (table) => {
    const b = { table };
    ['select', 'insert', 'update', 'delete', 'upsert', 'eq', 'order', 'limit'].forEach((m) => {
      b[m] = (...args) => {
        calls.push([table, m, ...args]);
        return b;
      };
    });
    b.single = () => Promise.resolve(reply);
    b.maybeSingle = () => Promise.resolve(reply);
    b.then = (res, rej) => Promise.resolve(reply).then(res, rej);
    return b;
  };
  const auth = {};
  ['signUp', 'signInWithPassword', 'signInWithIdToken', 'signOut', 'getSession'].forEach((m) => {
    auth[m] = vi.fn(async (arg) => {
      calls.push(['auth', m, arg]);
      return reply;
    });
  });
  const channel = { on: vi.fn(() => channel), subscribe: vi.fn(() => channel) };
  return {
    calls,
    auth,
    from: (t) => builder(t),
    rpc: vi.fn(async (name, args) => {
      calls.push(['rpc', name, args]);
      return reply;
    }),
    channel: vi.fn(() => channel),
    removeChannel: vi.fn(),
    _channel: channel,
  };
}

const ROW = {
  id: 'p1', title: 'Coffee walk', activity: 'coffee', host_id: 'u1', starts_at: '2026-12-18T12:30:00.000Z', duration_min: 90,
  venue_name: 'Roast', area: 'Jubilee Hills', city: 'Hyderabad', capacity: 6, about: 'hi', status: 'upcoming', audience: 'everyone',
  ups: 3, downs: 1, created_at: '2026-12-11T10:00:00.000Z',
  plan_members: [{ user_id: 'u1', role: 'host' }, { user_id: 'u2', role: 'member' }],
};

describe('backend: not connected', () => {
  it('answers politely instead of throwing', async () => {
    expect(await be.listPlans({}, null)).toEqual({ ok: false, error: 'The server is not connected yet.' });
    expect(await be.currentSession(null)).toBeNull();
    expect(be.onMessages('p1', () => {}, null)()).toBeUndefined();
  });
});

describe('backend: login', () => {
  it('checks email and password before calling the server', async () => {
    const db = fakeDb();
    expect((await be.signUpEmail('nope', 'longenough', '', db)).field).toBe('email');
    expect((await be.signUpEmail('a@b.co', 'short', '', db)).field).toBe('password');
    expect((await be.signInEmail('a@b.co', '', db)).field).toBe('password');
    expect(db.calls).toHaveLength(0);
  });

  it('signs up, logs in, and passes the Google token through', async () => {
    const db = fakeDb({ data: { user: { id: 'u1' } }, error: null });
    expect((await be.signUpEmail(' a@b.co ', 'longenough', 'Asha', db)).ok).toBe(true);
    expect(db.auth.signUp).toHaveBeenCalledWith({ email: 'a@b.co', password: 'longenough', options: { data: { name: 'Asha' } } });
    expect((await be.signInEmail('a@b.co', 'pw', db)).ok).toBe(true);
    expect((await be.signInGoogle('tok', db)).ok).toBe(true);
    expect(db.auth.signInWithIdToken).toHaveBeenCalledWith({ provider: 'google', token: 'tok' });
    expect((await be.signInGoogle('', db)).ok).toBe(false);
  });

  it('turns server errors into plain messages', async () => {
    const db = fakeDb({ data: null, error: { message: 'Invalid login credentials' } });
    expect(await be.signInEmail('a@b.co', 'pw', db)).toEqual({ ok: false, error: 'Wrong email or password.' });
    expect(be.friendlyError(new TypeError('Failed to fetch'))).toMatch(/No connection/);
    expect(be.friendlyError({})).toMatch(/Something went wrong/);
  });

  it('survives a client that throws', async () => {
    const db = fakeDb();
    db.auth.signInWithPassword = async () => {
      throw new Error('boom');
    };
    expect(await be.signInEmail('a@b.co', 'pw', db)).toEqual({ ok: false, error: 'boom' });
  });

  it('reads the current session', async () => {
    const db = fakeDb({ data: { session: { access_token: 't', user: { id: 'u1', email: 'a@b.co' } } }, error: null });
    expect(await be.currentSession(db)).toEqual({ id: 'u1', email: 'a@b.co', token: 't' });
    expect(await be.currentSession(fakeDb({ data: { session: null }, error: null }))).toBeNull();
  });
});

describe('backend: profile', () => {
  it('saves only known fields', async () => {
    const db = fakeDb({ data: { id: 'u1' }, error: null });
    await be.saveProfile('u1', { name: 'Asha', id: 'hack', admin: true }, db);
    expect(db.calls.find((c) => c[1] === 'update')[2]).toEqual({ name: 'Asha' });
    const none = fakeDb();
    expect((await be.saveProfile('u1', { admin: true }, none)).ok).toBe(true);
    expect(none.calls).toHaveLength(0);
  });
});

describe('backend: plans', () => {
  it('maps a row to the app plan and back', () => {
    const plan = be.rowToPlan(ROW);
    expect(plan).toMatchObject({ id: 'p1', hostId: 'u1', venue: 'Roast', area: 'Jubilee Hills', capacity: 6, attendees: ['u2'], chatId: 'p1', ups: 3, downs: 1 });
    expect(plan.start).toBe(Date.parse(ROW.starts_at));
    const row = be.planToRow(plan);
    expect(row).toMatchObject({ title: 'Coffee walk', venue_name: 'Roast', starts_at: ROW.starts_at, duration_min: 90 });
    expect(row).not.toHaveProperty('host_id');
    expect(row).not.toHaveProperty('ups');
    expect(be.planToRow({ capacity: 4 })).toEqual({ capacity: 4 });
  });

  it('lists upcoming plans for a city', async () => {
    const db = fakeDb({ data: [ROW], error: null });
    const res = await be.listPlans({ city: 'Hyderabad' }, db);
    expect(res.data[0].id).toBe('p1');
    expect(db.calls).toContainEqual(['plans', 'eq', 'city', 'Hyderabad']);
    expect(db.calls).toContainEqual(['plans', 'eq', 'status', 'upcoming']);
  });

  it('validates before creating and sets the host', async () => {
    const db = fakeDb({ data: ROW, error: null });
    expect((await be.createPlan('u1', { title: 'x', city: 'Hyderabad', capacity: 4 }, db)).field).toBe('title');
    expect((await be.createPlan('u1', { title: 'Coffee', capacity: 4 }, db)).field).toBe('city');
    expect((await be.createPlan('u1', { title: 'Coffee', city: 'Hyderabad', capacity: 99 }, db)).field).toBe('capacity');
    expect(db.calls).toHaveLength(0);
    const ok = await be.createPlan('u1', { title: 'Coffee', city: 'Hyderabad', capacity: 4 }, db);
    expect(ok.ok).toBe(true);
    expect(db.calls.find((c) => c[1] === 'insert')[2]).toMatchObject({ host_id: 'u1', title: 'Coffee' });
  });

  it('cancels with a reason', async () => {
    const db = fakeDb();
    await be.cancelPlan('p1', 'rain', db);
    expect(db.calls).toContainEqual(['plans', 'update', { status: 'cancelled', cancel_reason: 'rain' }]);
  });
});

describe('backend: joining and votes', () => {
  it('requests, decides through the database function, and leaves', async () => {
    const db = fakeDb({ data: { id: 'r1' }, error: null });
    expect((await be.requestJoin('p1', 'u2', 'hi', db)).ok).toBe(true);
    await be.decideRequest('r1', true, db);
    expect(db.rpc).toHaveBeenCalledWith('decide_join_request', { req: 'r1', decision: 'accepted' });
    await be.decideRequest('r1', false, db);
    expect(db.rpc).toHaveBeenLastCalledWith('decide_join_request', { req: 'r1', decision: 'declined' });
    await be.leavePlan('p1', 'u2', db);
    expect(db.calls).toContainEqual(['plan_members', 'delete']);
  });

  it('reports a full plan in plain words', async () => {
    const db = fakeDb({ data: null, error: { message: 'plan is full' } });
    expect(await be.decideRequest('r1', true, db)).toEqual({ ok: false, error: 'This plan is full.' });
  });

  it('upserts a vote and deletes it for 0', async () => {
    const db = fakeDb();
    await be.setVote('p1', 'u2', 1, db);
    expect(db.calls).toContainEqual(['plan_votes', 'upsert', { plan_id: 'p1', user_id: 'u2', value: 1 }]);
    await be.setVote('p1', 'u2', 0, db);
    expect(db.calls).toContainEqual(['plan_votes', 'delete']);
  });
});

describe('backend: chat', () => {
  const MSG = { id: 'm1', sender_id: 'u2', kind: 'text', text: 'hello', created_at: '2026-12-11T10:00:00.000Z' };

  it('returns messages oldest first', async () => {
    const newer = { ...MSG, id: 'm2', created_at: '2026-12-11T10:05:00.000Z' };
    const res = await be.listMessages('p1', {}, fakeDb({ data: [newer, MSG], error: null }));
    expect(res.data.map((m) => m.id)).toEqual(['m1', 'm2']);
    expect(res.data[0]).toMatchObject({ from: 'u2', text: 'hello' });
  });

  it('refuses an empty message and trims long ones', async () => {
    const db = fakeDb({ data: MSG, error: null });
    expect((await be.sendMessage('p1', 'u2', '   ', db)).ok).toBe(false);
    expect(db.calls).toHaveLength(0);
    await be.sendMessage('p1', 'u2', 'x'.repeat(3000), db);
    expect(db.calls.find((c) => c[1] === 'insert')[2].text).toHaveLength(2000);
  });

  it('listens for new messages and stops cleanly', () => {
    const db = fakeDb();
    const seen = [];
    const stop = be.onMessages('p1', (m) => seen.push(m), db);
    const [, filter, handler] = db._channel.on.mock.calls[0];
    expect(filter.filter).toBe('chat_plan_id=eq.p1');
    handler({ new: MSG });
    expect(seen[0]).toMatchObject({ id: 'm1', from: 'u2' });
    stop();
    expect(db.removeChannel).toHaveBeenCalled();
  });

  it('marks system messages', () => {
    expect(be.rowToMessage({ ...MSG, kind: 'system' })).toMatchObject({ from: 'system', kind: 'system' });
  });
});
