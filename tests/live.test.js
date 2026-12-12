import { describe, expect, it } from 'vitest';
import { liveChatIds, mergeLive, planRow } from '../src/lib/live';

const ME = '11111111-1111-1111-1111-111111111111';
const HOST = '22222222-2222-2222-2222-222222222222';
const GUEST = '33333333-3333-3333-3333-333333333333';
let n = 0;
const helpers = { venue: (name, area) => ({ name, area, km: 3, map: [1, 2] }), cover: (a) => `cover-${a}`, viewingChat: null, newId: (p) => `${p}-${++n}` };
const blank = () => ({ plans: {}, chats: {}, joins: {}, requests: [], notifications: [], remotePeople: {} });
const row = (over = {}) => ({
  id: 'p1', host_id: HOST, title: 'Chai at six', activity: 'coffee', about: 'Come along', venue_name: 'Corner Café', area: 'Madhapur', city: 'Hyderabad',
  starts_at: new Date(Date.now() + 3600e3).toISOString(), duration_min: 90, capacity: 5, audience: 'nearby', status: 'upcoming', created_at: new Date().toISOString(),
  plan_members: [{ user_id: HOST, role: 'host' }], ...over,
});
const data = (over = {}) => ({ plans: [row()], requests: [], profiles: [{ id: HOST, name: 'Asha', area: 'Madhapur' }], messages: [], ...over });

describe('live plans', () => {
  it('sends the server one more seat than the open spots (the host counts there)', () => {
    const r = planRow({ title: '  Walk  ', activity: 'walk', start: Date.now(), capacity: 4, venue: 'KBR Park', area: 'Jubilee Hills' }, 'Hyderabad');
    expect(r).toMatchObject({ title: 'Walk', capacity: 5, city: 'Hyderabad', venue_name: 'KBR Park' });
    expect(planRow({ title: 'x', start: 0, capacity: 99 }).capacity).toBe(50);
  });

  it("shows another person's plan to everyone, with the host's name", () => {
    const s = blank();
    mergeLive(s, data(), ME, helpers);
    const p = s.plans['r-p1'];
    expect(p).toMatchObject({ remote: true, remoteId: 'p1', hostId: `u-${HOST}`, title: 'Chai at six', capacity: 4, attendees: [], km: 3, image: 'cover-coffee' });
    expect(s.remotePeople[`u-${HOST}`].name).toBe('Asha');
  });

  it('keeps my own published plan as one plan, not a copy', () => {
    const s = blank();
    s.plans.local1 = { id: 'local1', remoteId: 'p1', hostId: 'me', chatId: 'c-local1', status: 'upcoming', attendees: [], pendingLive: true };
    mergeLive(s, data({ plans: [row({ host_id: ME, plan_members: [{ user_id: ME, role: 'host' }, { user_id: GUEST, role: 'member' }] })] }), ME, helpers);
    expect(Object.keys(s.plans)).toEqual(['local1']);
    expect(s.plans.local1.attendees).toEqual([`u-${GUEST}`]);
    expect(s.plans.local1.pendingLive).toBeUndefined();
    expect(s.chats['c-local1'].members).toEqual(['me', `u-${GUEST}`]);
  });

  it('tells the host about a new join request once', () => {
    const s = blank();
    s.plans.local1 = { id: 'local1', remoteId: 'p1', hostId: 'me', chatId: 'c-local1', status: 'upcoming', attendees: [] };
    const d = data({ plans: [row({ host_id: ME, plan_members: [{ user_id: ME, role: 'host' }] })], requests: [{ id: 'q1', plan_id: 'p1', user_id: GUEST, message: 'Hi', status: 'pending', created_at: new Date().toISOString() }], profiles: [{ id: GUEST, name: 'Ravi' }] });
    expect(mergeLive(s, d, ME, helpers).map((e) => e.type)).toEqual(['request']);
    expect(s.requests[0]).toMatchObject({ dir: 'in', status: 'pending', personId: `u-${GUEST}`, remoteId: 'q1', live: true });
    expect(mergeLive(s, d, ME, helpers)).toEqual([]);
    expect(s.requests).toHaveLength(1);
  });

  it('moves me from pending to joined only when the real host accepts', () => {
    const s = blank();
    const pending = { id: 'q2', plan_id: 'p1', user_id: ME, message: '', status: 'pending', created_at: new Date().toISOString() };
    mergeLive(s, data({ requests: [pending] }), ME, helpers);
    expect(s.joins['r-p1']).toBe('pending');
    const accepted = data({ plans: [row({ plan_members: [{ user_id: HOST, role: 'host' }, { user_id: ME, role: 'member' }] })], requests: [{ ...pending, status: 'accepted' }] });
    expect(mergeLive(s, accepted, ME, helpers).map((e) => e.type)).toEqual(['accepted']);
    expect(s.joins['r-p1']).toBe('joined');
    expect(s.plans['r-p1'].attendees).toEqual(['me']);
    expect(s.chats['c-r-p1'].members).toEqual([`u-${HOST}`, 'me']);
    expect(liveChatIds(s)).toEqual(['p1']);
    expect(mergeLive(s, accepted, ME, helpers)).toEqual([]);
  });

  it('clears a declined request', () => {
    const s = blank();
    const jr = { id: 'q3', plan_id: 'p1', user_id: ME, status: 'pending', created_at: new Date().toISOString() };
    mergeLive(s, data({ requests: [jr] }), ME, helpers);
    expect(mergeLive(s, data({ requests: [{ ...jr, status: 'declined' }] }), ME, helpers).map((e) => e.type)).toEqual(['declined']);
    expect(s.joins['r-p1']).toBeUndefined();
  });

  it('adds chat messages once and matches my own sent message instead of doubling it', () => {
    const s = blank();
    s.plans.local1 = { id: 'local1', remoteId: 'p1', hostId: 'me', chatId: 'c-local1', status: 'upcoming', attendees: [] };
    s.chats['c-local1'] = { id: 'c-local1', planId: 'local1', members: ['me'], unread: 0, messages: [{ id: 'm-x', from: 'me', text: 'Hello all', live: true, at: Date.now() }] };
    const d = data({
      plans: [row({ host_id: ME, plan_members: [{ user_id: ME, role: 'host' }, { user_id: GUEST, role: 'member' }] })],
      messages: [
        { id: 'b', chat_plan_id: 'p1', sender_id: GUEST, kind: 'text', text: 'On my way', created_at: new Date(Date.now() + 1000).toISOString() },
        { id: 'a', chat_plan_id: 'p1', sender_id: ME, kind: 'text', text: 'Hello all', created_at: new Date().toISOString() },
      ],
    });
    expect(mergeLive(s, d, ME, helpers).map((e) => e.type)).toEqual(['message']);
    expect(s.chats['c-local1'].messages.map((m) => m.id)).toEqual(['sm-a', 'sm-b']);
    expect(s.chats['c-local1'].unread).toBe(1);
    mergeLive(s, d, ME, helpers);
    expect(s.chats['c-local1'].messages).toHaveLength(2);
  });

  it('marks a cancelled plan and removes finished plans I am not part of', () => {
    const s = blank();
    mergeLive(s, data(), ME, helpers);
    mergeLive(s, data({ plans: [row({ status: 'cancelled' })] }), ME, helpers);
    expect(s.plans['r-p1'].status).toBe('cancelled');
    mergeLive(s, data({ plans: [] }), ME, helpers);
    expect(s.plans['r-p1']).toBeUndefined();
  });
});
