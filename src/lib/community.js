/**
 * Fryyday Community — Reddit-style communities, posts, threaded comments and moderation.
 *
 * All community data is shared by every account on this device (one store, not one per account),
 * so posts written on one account are visible to the others — like a real forum.
 * When the backend exists (see BACKEND.md) this file's shape maps 1:1 onto tables:
 * communities, posts, comments, votes, reports, bans, moderators, admins, audit_log.
 */
import { HOUR, MIN, DAY } from './dates';

export const COMMUNITY_KEY = 'fryyday:community';
export const COMMUNITY_VERSION = 1;

export const NAME_MIN = 3;
export const NAME_MAX = 40;
export const SLUG_MIN = 3;
export const SLUG_MAX = 21;
export const TITLE_MIN = 4;
export const TITLE_MAX = 300;
export const BODY_MAX = 10000;
export const COMMENT_MAX = 5000;
export const MAX_PINS = 2;
export const MAX_RULES = 10;

export const CATEGORIES = ['Food', 'Outdoors', 'Sports', 'Movies', 'Music', 'Games', 'City life', 'Learning', 'Wellness', 'Other'];

export const COLORS = ['#eaff00', '#ff6b4a', '#3ee28f', '#4aa8ff', '#b77cff', '#ff5fa8', '#ffb020', '#2fd5d0'];

export const EMOJIS = ['☕', '🍜', '🌿', '🏓', '🎬', '🎸', '🎲', '🏙️', '📚', '🧘', '🚴', '🏃', '📸', '🎨', '💬', '🔥'];

export const REPORT_REASONS = [
  'Spam or self-promotion',
  'Harassment or bullying',
  'Hate or discrimination',
  'Unsafe meetup or personal info shared',
  'Misinformation',
  'Breaks community rules',
  'Something else',
];

export const REMOVE_REASONS = ['Breaks community rules', 'Spam', 'Off-topic', 'Low effort', 'Unsafe or personal info', 'Harassment'];

/* --------------------------------------------------------------------------
   Validation
   -------------------------------------------------------------------------- */

export function slugify(name) {
  return name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, SLUG_MAX);
}

export function slugProblem(slug, communities, ignoreId) {
  if (!slug || slug.length < SLUG_MIN) return `Use at least ${SLUG_MIN} characters.`;
  if (slug.length > SLUG_MAX) return `Use ${SLUG_MAX} characters or fewer.`;
  if (!/^[a-z0-9_]+$/.test(slug)) return 'Only lowercase letters, numbers and _ are allowed.';
  if (Object.values(communities).some((c) => c.slug === slug && c.id !== ignoreId)) return `c/${slug} is already taken.`;
  return '';
}

export function linkProblem(link) {
  if (!link) return '';
  try {
    const u = new URL(link);
    return u.protocol === 'http:' || u.protocol === 'https:' ? '' : 'Links must start with http:// or https://';
  } catch {
    return 'That doesn’t look like a valid link.';
  }
}

export function domainOf(link) {
  try {
    return new URL(link).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/* --------------------------------------------------------------------------
   Scores and sorting
   -------------------------------------------------------------------------- */

export function score(item) {
  const mine = Object.values(item.votes || {}).reduce((s, v) => s + v, 0);
  return (item.baseScore || 0) + mine;
}

export const hot = (item) => {
  const s = score(item);
  return Math.sign(s) * Math.log10(Math.max(Math.abs(s), 1)) + item.createdAt / 1000 / 45000;
};

export function sortPosts(list, sort) {
  const arr = [...list];
  if (sort === 'new') arr.sort((a, b) => b.createdAt - a.createdAt);
  else if (sort === 'top') arr.sort((a, b) => score(b) - score(a) || b.createdAt - a.createdAt);
  else arr.sort((a, b) => hot(b) - hot(a));
  return arr;
}

export function sortComments(list, sort) {
  const arr = [...list];
  if (sort === 'new') arr.sort((a, b) => b.createdAt - a.createdAt);
  else if (sort === 'old') arr.sort((a, b) => a.createdAt - b.createdAt);
  else arr.sort((a, b) => score(b) - score(a) || a.createdAt - b.createdAt);
  return arr;
}

export function formatCount(n) {
  const abs = Math.abs(n);
  if (abs >= 1000000) return `${(n / 1000000).toFixed(1)}m`;
  if (abs >= 1000) return `${(n / 1000).toFixed(abs >= 10000 ? 0 : 1)}k`;
  return String(n);
}

/* --------------------------------------------------------------------------
   Images for posts (kept small so they fit in device storage)
   -------------------------------------------------------------------------- */

export function resizePostImage(file, max = 960) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type?.startsWith('image/')) {
      reject(new Error('Please choose an image file.'));
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      reject(new Error('That image is too large (max 15 MB).'));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read that file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('That image could not be opened.'));
      img.onload = () => {
        const ratio = Math.min(1, max / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * ratio));
        const h = Math.max(1, Math.round(img.height * ratio));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('This browser can’t process images.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/* --------------------------------------------------------------------------
   Demo content (authors are the demo people from catalog.js)
   -------------------------------------------------------------------------- */

export function createCommunitySeed(now = Date.now()) {
  const ago = (ms) => now - ms;
  const community = (id, slug, name, emoji, color, category, description, createdBy, mods, members, extra = {}) => ({
    id,
    slug,
    name,
    emoji,
    color,
    category,
    description,
    type: 'public',
    rules: [],
    createdBy,
    createdAt: ago(60 * DAY),
    mods,
    members: [],
    baseMembers: members,
    banned: [],
    featured: false,
    locked: false,
    ...extra,
  });

  const communities = {
    'cm-hydfood': community('cm-hydfood', 'hyderabad_food', 'Hyderabad Foodies', '🍜', '#ff6b4a', 'Food', 'Biryani debates, hidden dosa spots and food walks around the city. Share where you ate and who you met.', 'diya', ['diya', 'rahul'], 18420, {
      featured: true,
      rules: [
        { title: 'Name the place', body: 'Always include the restaurant or stall name and area.' },
        { title: 'No paid promotion', body: 'Owners and influencers must disclose. Ads are removed.' },
        { title: 'Be kind about taste', body: 'Disagree about food, never about people.' },
      ],
    }),
    'cm-pickle': community('cm-pickle', 'pickleball_hyd', 'Pickleball Hyderabad', '🏓', '#3ee28f', 'Sports', 'Find partners, courts and weekend games. All levels welcome — we were all beginners once.', 'rohit', ['rohit'], 6240, {
      rules: [
        { title: 'Games need time + court', body: 'Looking-for-player posts must include time, court and level.' },
        { title: 'Respect no-shows policy', body: 'Cancel early if you can’t make it.' },
      ],
    }),
    'cm-walk': community('cm-walk', 'weekend_walkers', 'Weekend Walkers', '🌿', '#2fd5d0', 'Outdoors', 'Sunrise walks, lake loops, heritage trails. Slow pace, good company.', 'ananya', ['ananya', 'meera'], 9310, { featured: true }),
    'cm-newcity': community('cm-newcity', 'new_in_town', 'New in Town', '🏙️', '#4aa8ff', 'City life', 'Just moved here? Ask anything — neighbourhoods, commutes, where to make friends.', 'karthik', ['karthik'], 12880, {
      rules: [
        { title: 'Search first', body: 'Common questions get answered in the weekly thread.' },
        { title: 'No personal contact info in public', body: 'Use Fryyday chat to share numbers.' },
      ],
    }),
    'cm-movies': community('cm-movies', 'movie_buffs', 'Movie Buffs', '🎬', '#b77cff', 'Movies', 'Reviews, hot takes and group movie nights. Spoilers must be tagged.', 'megha', ['megha'], 7750),
    'cm-coffee': community('cm-coffee', 'coffee_crawl', 'Coffee Crawl', '☕', '#ffb020', 'Food', 'Filter coffee vs. pour-over, café reviews, and the best places to work or meet.', 'rahul', ['rahul'], 5120),
  };

  const post = (id, communityId, authorId, minsAgo, baseScore, title, body, extra = {}) => ({
    id,
    communityId,
    authorId,
    title,
    body,
    kind: 'text',
    link: '',
    image: null,
    flair: '',
    createdAt: ago(minsAgo * MIN),
    editedAt: null,
    baseScore,
    votes: {},
    pinned: false,
    locked: false,
    removed: null,
    deleted: false,
    reports: [],
    ...extra,
  });

  const posts = {
    'ps-1': post('ps-1', 'cm-hydfood', 'diya', 3 * 60, 842, 'Which place has the best Hyderabadi biryani in 2026? Settle it.', 'Every year we argue, so let’s do it properly. Name the place, the area, and ONE reason. Top answer gets a group food walk this Sunday — I’ll host on Fryyday.', { flair: 'Discussion', pinned: true }),
    'ps-2': post('ps-2', 'cm-hydfood', 'rahul', 9 * 60, 311, 'Found a tiny dosa stall near Ameerpet metro that opens at 6am', 'Ghee podi dosa for ₹60. The uncle remembers your order on day two. Going again Saturday 8am if anyone wants to come — will post a plan.', { flair: 'Hidden gem' }),
    'ps-3': post('ps-3', 'cm-pickle', 'rohit', 2 * 60, 126, 'Need 2 players for doubles — Saturday 7am, Jubilee Hills courts', 'Intermediate level (3.0–3.5). Court is booked, just need two more. Comment with your level!', { flair: 'Looking for players' }),
    'ps-4': post('ps-4', 'cm-pickle', 'sid', 26 * 60, 89, 'Beginner here — which paddle should I buy under ₹3,000?', 'Started playing last month and borrowing paddles is getting awkward. Any recommendations that won’t fall apart?', { flair: 'Question' }),
    'ps-5': post('ps-5', 'cm-walk', 'ananya', 5 * 60, 402, 'Sunrise loop around Durgam Cheruvu — photos from today', 'Eleven of us showed up, mostly strangers. Two people stayed for breakfast and are now planning a trek. This is why I love this group.', { flair: 'Meetup recap', pinned: true }),
    'ps-6': post('ps-6', 'cm-newcity', 'karthik', 30, 57, 'Moved from Pune last week. How do you actually make friends here as an adult?', 'Work is remote, I don’t drink much, and I know nobody. What worked for you?', { flair: 'Question' }),
    'ps-7': post('ps-7', 'cm-newcity', 'vikram', 2 * DAY / MIN, 233, 'Weekly thread: best areas to live for newcomers (2026 edition)', 'Rent, commute, vibe — drop your area and one honest pro and con.', { flair: 'Weekly thread', pinned: true }),
    'ps-8': post('ps-8', 'cm-movies', 'megha', 7 * 60, 178, 'Unpopular opinion: watching movies alone in theatres is underrated', 'No one to negotiate seats or snacks with. I go alone and then meet people from the movie-night plans to discuss after. Best of both.', { flair: 'Hot take' }),
    'ps-9': post('ps-9', 'cm-coffee', 'rahul', 14 * 60, 95, 'Cafés that are actually good for a first meetup (quiet, not too pricey)', 'Starting a list. Rule: you must be able to hear each other talk. Add yours with area.', { flair: 'List' }),
    'ps-10': post('ps-10', 'cm-movies', 'aarav', 40 * 60, 64, 'Group screening of the new Rajamouli film — who’s in?', 'Thinking Friday 9pm show at Prasads. Will create a Fryyday plan once 6 people are in.', { flair: 'Meetup' }),
  };

  const comment = (id, postId, parentId, authorId, minsAgo, baseScore, body) => ({
    id,
    postId,
    parentId,
    authorId,
    body,
    createdAt: ago(minsAgo * MIN),
    editedAt: null,
    baseScore,
    votes: {},
    removed: null,
    deleted: false,
    reports: [],
  });

  const comments = {
    'cs-1': comment('cs-1', 'ps-1', null, 'rahul', 170, 214, 'Shah Ghouse, Tolichowki. The rice-to-meat ratio is unmatched and it’s open late.'),
    'cs-2': comment('cs-2', 'ps-1', 'cs-1', 'meera', 160, 88, 'Late-night Shah Ghouse after a movie is a personality trait at this point 😄'),
    'cs-3': comment('cs-3', 'ps-1', null, 'karthik', 150, 131, 'Hot take: Café Bahar. Less oily, better spice. Fight me.'),
    'cs-4': comment('cs-4', 'ps-1', 'cs-3', 'diya', 140, 47, 'Respectfully, this is the correct answer for weekday biryani.'),
    'cs-5': comment('cs-5', 'ps-1', null, 'vikram', 120, 76, 'Pista House for the haleem season, but biryani? Paradise is overrated now.'),
    'cs-6': comment('cs-6', 'ps-3', null, 'sid', 100, 12, 'I’m around 3.0, would love to join!'),
    'cs-7': comment('cs-7', 'ps-3', 'cs-6', 'rohit', 95, 6, 'Perfect, see you there. I’ll create the plan so you can request to join.'),
    'cs-8': comment('cs-8', 'ps-6', null, 'ananya', 20, 34, 'Join one walk with us. Nobody knows anyone at first and that’s the point. Weekend Walkers meets every Sunday.'),
    'cs-9': comment('cs-9', 'ps-6', null, 'megha', 15, 21, 'Movie nights! You don’t have to talk during the movie and you have something to talk about after.'),
    'cs-10': comment('cs-10', 'ps-6', 'cs-9', 'karthik', 10, 8, 'That’s actually a great low-pressure idea. Thanks!'),
    'cs-11': comment('cs-11', 'ps-5', null, 'meera', 280, 55, 'The breakfast after was the best part. Same time next week?'),
    'cs-12': comment('cs-12', 'ps-8', null, 'aarav', 400, 44, 'Agree. Solo for the first watch, group for the rewatch.'),
    'cs-13': comment('cs-13', 'ps-9', null, 'meera', 800, 19, 'Roastery Coffee House, Banjara Hills — quiet upstairs before 5pm.'),
    'cs-14': comment('cs-14', 'ps-2', null, 'sid', 500, 15, 'Count me in for Saturday!'),
  };

  return {
    version: COMMUNITY_VERSION,
    communities,
    posts,
    comments,
    users: {},
    admins: [],
    siteBans: [],
    log: [],
    seededAt: now,
  };
}

/** Make sure a loaded blob has every field the app expects (old or hand-edited saves). */
export function normalizeCommunityState(raw) {
  if (!raw || typeof raw !== 'object' || raw.version !== COMMUNITY_VERSION) return null;
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const arr = (v) => (Array.isArray(v) ? v : []);
  const communities = {};
  for (const [id, c] of Object.entries(obj(raw.communities))) {
    if (!c || typeof c.slug !== 'string' || typeof c.name !== 'string') continue;
    communities[id] = { ...c, id, rules: arr(c.rules), mods: arr(c.mods), members: arr(c.members), banned: arr(c.banned), baseMembers: Number(c.baseMembers) || 0 };
  }
  const posts = {};
  for (const [id, p] of Object.entries(obj(raw.posts))) {
    if (!p || !communities[p.communityId] || typeof p.title !== 'string') continue;
    posts[id] = { ...p, id, votes: obj(p.votes), reports: arr(p.reports), body: typeof p.body === 'string' ? p.body : '' };
  }
  const comments = {};
  for (const [id, c] of Object.entries(obj(raw.comments))) {
    if (!c || !posts[c.postId] || typeof c.body !== 'string') continue;
    comments[id] = { ...c, id, votes: obj(c.votes), reports: arr(c.reports) };
  }
  return {
    version: COMMUNITY_VERSION,
    communities,
    posts,
    comments,
    users: obj(raw.users),
    admins: arr(raw.admins),
    siteBans: arr(raw.siteBans),
    log: arr(raw.log).slice(0, 500),
    seededAt: raw.seededAt || Date.now(),
  };
}

export const memberCount = (c) => (c.baseMembers || 0) + c.members.length;

export const SINCE = { day: DAY, week: 7 * DAY, hour: HOUR };
