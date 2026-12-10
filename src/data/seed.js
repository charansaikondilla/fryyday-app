import { at, daysUntil, dayKey, MIN, HOUR, DAY } from '../lib/dates';
import { IMG } from './images';
import { venueByName } from './catalog';

export const ME = 'me';
export const STATE_VERSION = 3;

function plan(p) {
  const v = venueByName(p.venue);
  return {
    durationMin: 90,
    status: 'upcoming',
    audience: 'nearby',
    attendees: [],
    map: v ? v.map : [50, 50],
    km: v ? v.km : 2,
    area: v ? v.area : 'Jubilee Hills',
    ...p,
  };
}

export function defaultUser() {
  return {
    id: ME,
    name: '',
    photo: null,
    photos: [], // real gallery photos (data URLs)
    phone: '',
    email: '',
    city: 'Hyderabad',
    area: 'Jubilee Hills',
    bio: 'Coffee, long walks & good company.',
    interests: ['coffee', 'walk', 'movies'],
  };
}

export function defaultSettings() {
  return {
    homeLayout: 'grid',
    discoverable: true,
    friendRequests: true,
    location: 'area',
    visible: true,
    radiusKm: 5,
    notifications: { requests: true, messages: true, reminders: true, updates: true, tips: false },
  };
}

/** All the "live" demo data, generated relative to right now so it never goes stale. */
/** Past-meetup attendance for the demo data (kept in the saved state, so a host can edit it). */
export function seedAttendance() {
  return {
    'p-boardgames': { [ME]: 'attended', rohit: 'attended', diya: 'attended', sid: 'missed', megha: 'attended' },
    'p-sunrise': { [ME]: 'attended', meera: 'attended', rohan: 'missed', karthik: 'attended' },
  };
}

export function createSeed() {
  const now = Date.now();
  const sat = daysUntil(6);
  const sun = daysUntil(0);

  const plans = [
    plan({
      id: 'p-coffee',
      title: 'Coffee & conversations',
      activity: 'coffee',
      hostId: 'ananya',
      start: at(0, '17:30'),
      venue: 'Jubilee Hills Café',
      capacity: 6,
      attendees: ['rohit', 'megha', 'karthik'],
      image: IMG['coffee-crew'],
      heroImage: IMG['friends-cafe'],
      about: 'Good coffee, easy conversation, and a few new faces. A relaxed coffee break with new people.',
      chatId: 'c-coffee',
    }),
    plan({
      id: 'p-stroll',
      title: 'Sunset stroll',
      activity: 'walk',
      hostId: 'sid',
      start: at(0, '18:00'),
      venue: 'KBR Park',
      capacity: 8,
      attendees: ['vikram', 'ananyaR', 'meeraI'],
      image: IMG['sunset-stroll'],
      about: 'An easy loop around KBR Park as the sun goes down. All paces welcome.',
      chatId: 'c-stroll',
    }),
    plan({
      id: 'p-parkwalk',
      title: 'Evening park walk',
      activity: 'walk',
      hostId: 'karthikR',
      start: at(0, '18:30'),
      venue: 'Jubilee Hills Nature Park',
      capacity: 10,
      attendees: ['rohan', 'meeraI'],
      image: IMG['evening-walk'],
      about: 'Shady trails, fresh air and an easy 5 km loop. Water bottles recommended.',
      chatId: 'c-parkwalk',
    }),
    plan({
      id: 'p-daily',
      title: 'Evening coffee meetup',
      activity: 'coffee',
      hostId: 'vikram',
      start: at(0, '19:00'),
      venue: 'The Daily Bean',
      capacity: 7,
      attendees: ['rahul', 'meera', 'diya', 'rohan'],
      image: IMG['daily-bean'],
      about: 'Cold brews and warm conversations on the patio at The Daily Bean.',
      chatId: 'c-daily',
    }),
    plan({
      id: 'p-banjara',
      title: 'Coffee at Banjara Hills',
      activity: 'coffee',
      hostId: 'rahul',
      start: at(0, '20:00'),
      venue: 'Roastery Coffee House',
      capacity: 6,
      attendees: ['megha', 'sid', 'vikram'],
      image: IMG['cafe-terrace'],
      about: 'Late-evening pour-overs and a chat about anything but work.',
      chatId: 'c-banjara',
    }),
    plan({
      id: 'p-tankbund',
      title: 'Tank Bund walk',
      activity: 'walk',
      hostId: 'rohan',
      start: at(0, '18:00'),
      venue: 'Tank Bund Promenade',
      capacity: 8,
      attendees: ['karthik', 'meeraI'],
      image: IMG['park-walk-group'],
      about: 'Lakeside breeze, city lights and a gentle pace.',
      chatId: 'c-tankbund',
    }),
    plan({
      id: 'p-pickle',
      title: 'Pickleball after work',
      activity: 'sports',
      hostId: 'rohit',
      start: at(0, '19:00'),
      venue: 'Hyderabad Paddle Club',
      capacity: 6,
      attendees: ['aarav', 'karthik', 'sid'],
      image: IMG['pickleball-player'],
      about: 'Casual doubles after work. Paddles available to borrow.',
      chatId: 'c-pickle',
    }),
    plan({
      id: 'p-movie',
      title: 'Movie night',
      activity: 'movies',
      hostId: 'diya',
      start: at(0, '21:00'),
      venue: 'Galleria Cinemas',
      capacity: 6,
      attendees: ['karthikR', 'rohan'],
      image: IMG['people-movies'],
      about: 'A new release on the big screen, then chai and hot takes.',
      chatId: 'c-movie',
    }),
    plan({
      id: 'p-streetfood',
      title: 'Street food crawl',
      activity: 'food',
      hostId: 'meera',
      start: at(0, '19:30'),
      venue: 'Sunday Table Bistro',
      capacity: 6,
      attendees: ['vikram', 'ananyaR'],
      image: IMG['people-food'],
      about: 'Three stops, small plates, big flavours. Bring an appetite.',
      chatId: 'c-streetfood',
    }),
    plan({
      id: 'p-biryani',
      title: 'Biryani & banter',
      activity: 'food',
      hostId: 'ananyaR',
      start: at(1, '20:00'),
      venue: 'Spice Route Kitchen',
      capacity: 8,
      attendees: ['vikram', 'rahul'],
      image: IMG['tile-food'],
      about: 'Share a table, try the house biryani and split the bill.',
      chatId: 'c-biryani',
    }),
    plan({
      id: 'p-pickle-sat',
      title: 'Pickleball Saturday',
      activity: 'sports',
      hostId: 'aarav',
      start: at(sat, '10:00'),
      venue: 'Hyderabad Paddle Club',
      capacity: 4,
      attendees: ['rohit', 'sid', 'diya', 'karthik'],
      image: IMG['pickleball-court'],
      about: 'Doubles with rotating partners. All levels welcome.',
      chatId: 'c-pickle-sat',
    }),
    plan({
      id: 'p-brunch',
      title: 'Sunday brunch club',
      activity: 'food',
      hostId: 'meeraI',
      start: at(sun, '11:00'),
      venue: 'Sunday Table Bistro',
      capacity: 8,
      attendees: ['ananyaR', 'megha'],
      image: IMG['tile-food'],
      about: 'Slow brunch, good playlists and a long table.',
      chatId: 'c-brunch',
    }),
    plan({
      id: 'p-mywalk',
      title: 'Weekend park walk',
      activity: 'walk',
      hostId: ME,
      start: at(sat, '07:00'),
      venue: 'KBR Park',
      capacity: 8,
      attendees: ['diya', 'rohan'],
      image: IMG['tile-walk'],
      about: 'A breezy loop around KBR Park before the city wakes up.',
      chatId: 'c-mywalk',
    }),
    plan({
      id: 'p-mycoffee',
      title: 'Sunday coffee & chill',
      activity: 'coffee',
      hostId: ME,
      start: at(sun, '10:00'),
      venue: 'Third Wave Coffee',
      capacity: 5,
      attendees: ['karthikR'],
      image: IMG['latte-evening'],
      about: 'Slow Sunday, strong coffee, easy company.',
      chatId: 'c-mycoffee',
    }),
    plan({
      id: 'p-satcoffee',
      title: 'Saturday coffee',
      activity: 'coffee',
      hostId: 'megha',
      start: at(sat, '17:30'),
      venue: 'Third Wave Coffee',
      capacity: 6,
      attendees: [ME, 'rohit', 'meera'],
      image: IMG['cafe-checkin'],
      about: 'A relaxed catch-up over coffee. Everyone’s welcome!',
      chatId: 'c-satcoffee',
      change: { field: 'venue', from: 'Jubilee Hills Café', to: 'Third Wave Coffee', at: now - 20 * MIN },
    }),
    plan({
      id: 'p-boardgames',
      title: 'Board games night',
      activity: 'gaming',
      hostId: 'megha',
      start: at(-3, '19:00'),
      venue: 'The Daily Bean',
      capacity: 6,
      attendees: [ME, 'rohit', 'sid', 'diya'],
      image: IMG['friends-cafe'],
      about: 'Catan, coffee and a lot of friendly trash talk.',
      chatId: 'c-boardgames',
      status: 'past',
    }),
    plan({
      id: 'p-sunrise',
      title: 'Sunrise walk',
      activity: 'walk',
      hostId: 'karthik',
      start: at(-6, '06:30'),
      venue: 'KBR Park',
      capacity: 8,
      attendees: [ME, 'meera', 'rohan'],
      image: IMG['sunset-walk'],
      about: 'Golden hour, quiet paths and a chai stop after.',
      chatId: 'c-sunrise',
      status: 'past',
    }),
  ];

  const byId = Object.fromEntries(plans.map((p) => [p.id, p]));

  const msg = (from, text, ts, extra = {}) => ({
    id: `m_${Math.round(ts)}_${from}_${text.length}`,
    from,
    text,
    at: ts,
    ...extra,
  });

  const chats = {
    'c-coffee': {
      id: 'c-coffee',
      planId: 'p-coffee',
      title: 'Coffee crew',
      members: ['ananya', 'rohit', 'megha', 'karthik'],
      unread: 0,
      messages: [
        msg('ananya', 'Hey all! Our table for 5:30 is sorted ☕', now - 56 * MIN),
        msg('megha', 'Yay, can’t wait!', now - 50 * MIN),
        msg('ananya', 'See you at the café entrance!', now - 42 * MIN),
        msg('karthik', 'Perfect, see you there.', now - 36 * MIN),
      ],
    },
    'c-satcoffee': {
      id: 'c-satcoffee',
      planId: 'p-satcoffee',
      title: 'Saturday coffee',
      members: ['megha', 'rohit', 'meera', ME],
      unread: 2,
      messages: [
        msg('megha', 'Hi everyone! Excited for Saturday 🙌', now - DAY - 2 * HOUR),
        msg('rohit', 'Same here!', now - DAY - HOUR),
        msg('system', 'Megha changed the venue to Third Wave Coffee', now - 20 * MIN, { kind: 'system' }),
        msg('megha', 'Heads up — we moved to Third Wave Coffee, same time!', now - 19 * MIN),
      ],
    },
    'c-mywalk': {
      id: 'c-mywalk',
      planId: 'p-mywalk',
      title: 'Weekend park walk',
      members: [ME, 'diya', 'rohan'],
      unread: 1,
      messages: [
        msg(ME, 'Welcome to the walk crew! 🌿', now - 2 * DAY),
        msg('diya', 'Should I bring water bottles for everyone?', now - DAY),
        msg('rohan', 'I’ll bring snacks!', now - 3 * HOUR),
      ],
    },
    'c-mycoffee': {
      id: 'c-mycoffee',
      planId: 'p-mycoffee',
      title: 'Sunday coffee & chill',
      members: [ME, 'karthikR'],
      unread: 0,
      messages: [
        msg('system', 'You created this plan', now - DAY - 5 * HOUR, { kind: 'system' }),
        msg('karthikR', 'Third Wave has the best cold brew. Good pick!', now - 5 * HOUR),
      ],
    },
    'c-boardgames': {
      id: 'c-boardgames',
      planId: 'p-boardgames',
      title: 'Board games night',
      members: ['megha', 'rohit', 'sid', 'diya', ME],
      unread: 0,
      messages: [
        msg('megha', 'Bringing Catan and Codenames!', byId['p-boardgames'].start - 5 * HOUR),
        msg('sid', 'I call dibs on the blue pieces', byId['p-boardgames'].start - 4 * HOUR),
        msg('megha', 'Thanks for coming everyone! Same time next month?', byId['p-boardgames'].start + 4 * HOUR),
      ],
    },
  };

  const requests = [
    { id: 'r1', planId: 'p-mycoffee', personId: 'rahul', message: 'Would love to join you!', status: 'pending', dir: 'in', at: now - 5 * MIN },
    { id: 'r2', planId: 'p-mywalk', personId: 'meera', message: 'Count me in for the walk.', status: 'pending', dir: 'in', at: now - 62 * MIN },
    { id: 'r3', planId: 'p-pickle-sat', personId: 'aarav', message: 'Would love to play this weekend!', status: 'waitlist', dir: 'out', at: now - 2 * HOUR },
  ];

  const notifications = [
    { id: 'n1', type: 'request', personId: 'rahul', planId: 'p-mycoffee', at: now - 5 * MIN, read: false },
    { id: 'n2', type: 'change', planId: 'p-satcoffee', at: now - 20 * MIN, read: false },
    { id: 'n3', type: 'message', chatId: 'c-satcoffee', personId: 'megha', text: 'Heads up — we moved to Third Wave Coffee, same time!', at: now - 19 * MIN, read: false },
    { id: 'n4', type: 'request', personId: 'meera', planId: 'p-mywalk', at: now - 62 * MIN, read: true },
    { id: 'n5', type: 'review', planId: 'p-boardgames', at: at(-3, '22:30'), read: true },
    { id: 'n6', type: 'reminder', planId: 'p-sunrise', at: at(-6, '05:30'), read: true },
  ];

  return {
    seedDay: dayKey(),
    plans: byId,
    chats,
    requests,
    notifications,
    joins: { 'p-satcoffee': 'joined', 'p-boardgames': 'joined', 'p-sunrise': 'joined', 'p-pickle-sat': 'waitlist' },
    waitlist: { 'p-pickle-sat': 2 },
    invites: [{ id: 'inv1', planId: 'p-movie', fromId: 'diya', at: now - 2 * HOUR, status: 'pending' }],
    saved: ['p-stroll'],
    friends: ['aarav', 'diya', 'karthikR'],
    friendRequests: ['ananyaR', 'rohan'],
    sentFriendRequests: [],
    invited: {},
    checkins: {},
    // Who showed up to which meetup: { planId: { personId: 'attended' | 'missed' } }
    attendance: seedAttendance(),
    // Your +1 / -1 on each person: { personId: 1 | -1 }
    personVotes: {},
    reviews: { 'p-sunrise': { rating: 5, tags: ['Friendly host', 'Great conversation'], text: '', at: at(-6, '09:00') } },
    blocked: [],
    reports: [],
    draft: null,
  };
}
