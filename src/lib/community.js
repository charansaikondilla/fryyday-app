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
export const COMMUNITY_VERSION = 2;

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

export const DESC_MIN = 10;
export const DESC_MAX = 500;
export const LOCATION_MAX = 60;
export const GUIDELINES_MAX = 1000;
export const WELCOME_MAX = 500;
export const MAX_FLAIRS = 12;
export const FLAIR_MAX = 24;
export const POST_KINDS = ['text', 'image', 'link'];

/** Who can see and post in a community. */
export const COMMUNITY_TYPES = [
  { value: 'public', title: 'Public', sub: 'Anyone can see, join, post and comment.' },
  { value: 'restricted', title: 'Restricted', sub: 'Anyone can see and comment. Only moderators and approved members can post.' },
  { value: 'private', title: 'Private', sub: 'Only members can see posts. People ask to join and moderators approve them.' },
];

export const FLAIR_COLORS = ['#eaff00', '#ff6b4a', '#3ee28f', '#4aa8ff', '#b77cff', '#ff5fa8', '#ffb020', '#9aa0a6'];

/** Used when a community hasn't set up its own post flairs. */
export const DEFAULT_FLAIRS = ['Discussion', 'Question', 'Meetup', 'Meetup recap', 'Hidden gem', 'Hot take', 'Looking for players', 'Tips'];

export const RULE_TEMPLATES = [
  { title: 'Be kind and respectful', body: 'No harassment, hate or personal attacks.' },
  { title: 'Stay on topic', body: 'Posts must be about what this community is for.' },
  { title: 'No spam or self-promotion', body: 'Ads, referral links and repeated posts are removed.' },
  { title: 'Meet in public places', body: 'First meetups happen in public venues. Never share home addresses.' },
  { title: 'No personal contact info in public', body: 'Use Fryyday chat to share numbers.' },
  { title: 'Use the right flair', body: 'Pick the flair that matches your post so people can filter.' },
];

/** Fills in every setting a community needs (older saves and the demo data don't have them all). */
export function withCommunityDefaults(c) {
  const arr = (v) => (Array.isArray(v) ? v : []);
  const kinds = c.postTypes && typeof c.postTypes === 'object' ? c.postTypes : {};
  const postTypes = { text: kinds.text !== false, image: kinds.image !== false, link: kinds.link !== false };
  if (!postTypes.text && !postTypes.image && !postTypes.link) postTypes.text = true;
  return {
    ...c,
    type: ['public', 'restricted', 'private'].includes(c.type) ? c.type : 'public',
    icon: typeof c.icon === 'string' && c.icon.startsWith('data:image/') ? c.icon : null,
    banner: typeof c.banner === 'string' && c.banner.startsWith('data:image/') ? c.banner : null,
    nsfw: !!c.nsfw,
    location: typeof c.location === 'string' ? c.location : '',
    postTypes,
    flairs: arr(c.flairs).filter((f) => f && typeof f.text === 'string' && f.text.trim()),
    requireFlair: !!c.requireFlair,
    approvePosts: !!c.approvePosts,
    commentSort: ['best', 'new', 'old'].includes(c.commentSort) ? c.commentSort : 'best',
    guidelines: typeof c.guidelines === 'string' ? c.guidelines : '',
    welcome: typeof c.welcome === 'string' ? c.welcome : '',
    rules: arr(c.rules),
    mods: arr(c.mods),
    members: arr(c.members),
    banned: arr(c.banned),
    approved: arr(c.approved),
    requests: arr(c.requests).filter((r) => r && r.userId),
    baseMembers: Number(c.baseMembers) || 0,
  };
}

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

/** Every vote is exactly +1 (up) or −1 (down), one per person. */
export function voteTally(item) {
  let up = 0;
  let down = 0;
  for (const v of Object.values(item?.votes || {})) {
    if (v === 1) up += 1;
    else if (v === -1) down += 1;
  }
  return { up, down, score: up - down };
}

export const score = (item) => voteTally(item).score;

/** +3, −2 or 0 */
export function formatScore(n) {
  if (n > 0) return `+${formatCount(n)}`;
  if (n < 0) return `−${formatCount(-n)}`;
  return '0';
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

/** Center-crops an image to exactly width × height (community icons and banners). */
export function cropImage(file, width, height) {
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
        const scale = Math.max(width / img.width, height / img.height);
        const sw = width / scale;
        const sh = height / scale;
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('This browser can’t process images.'));
          return;
        }
        ctx.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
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
  // Real votes from the demo people: the author's own +1, then `up - 1` more upvotes and `down` downvotes.
  const DEMO = ['ananya', 'rahul', 'meera', 'rohit', 'megha', 'karthik', 'sid', 'vikram', 'rohan', 'aarav', 'diya'];
  let turn = 0;
  const votesFor = (authorId, [up, down]) => {
    const others = DEMO.filter((p) => p !== authorId);
    const start = (turn += 3) % others.length;
    const order = [...others.slice(start), ...others.slice(0, start)];
    const votes = { [authorId]: 1 };
    order.slice(0, Math.max(0, up - 1)).forEach((p) => (votes[p] = 1));
    order.slice(Math.max(0, up - 1), Math.max(0, up - 1) + down).forEach((p) => (votes[p] = -1));
    return votes;
  };
  const community = (id, slug, name, emoji, color, category, description, createdBy, mods, members, extra = {}) => withCommunityDefaults({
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
    location: 'Hyderabad',
    ...extra,
  });

  const communities = {
    'cm-hydfood': community('cm-hydfood', 'hyderabad_food', 'Hyderabad Foodies', '🍜', '#ff6b4a', 'Food', 'Biryani debates, hidden dosa spots and food walks around the city. Share where you ate and who you met.', 'diya', ['diya', 'rahul'], 18420, {
      featured: true,
      flairs: [
        { text: 'Discussion', color: '#4aa8ff' },
        { text: 'Hidden gem', color: '#3ee28f' },
        { text: 'Food walk', color: '#ffb020' },
        { text: 'Review', color: '#b77cff' },
      ],
      welcome: 'Welcome, foodie! Introduce yourself with your favourite dish and the area you live in.',
      guidelines: 'Always mention the place and the area. Photos make posts 3× more popular.',
      rules: [
        { title: 'Name the place', body: 'Always include the restaurant or stall name and area.' },
        { title: 'No paid promotion', body: 'Owners and influencers must disclose. Ads are removed.' },
        { title: 'Be kind about taste', body: 'Disagree about food, never about people.' },
      ],
    }),
    'cm-pickle': community('cm-pickle', 'pickleball_hyd', 'Pickleball Hyderabad', '🏓', '#3ee28f', 'Sports', 'Find partners, courts and weekend games. All levels welcome — we were all beginners once.', 'rohit', ['rohit'], 6240, {
      flairs: [
        { text: 'Looking for players', color: '#3ee28f' },
        { text: 'Question', color: '#4aa8ff' },
        { text: 'Gear', color: '#ffb020' },
        { text: 'Meetup recap', color: '#ff5fa8' },
      ],
      requireFlair: true,
      postTypes: { text: true, image: true, link: false },
      guidelines: 'Looking for players? Add the time, the court and your level (e.g. 3.0) in the title.',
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
    'cm-run': community('cm-run', 'sunrise_runners', 'Sunrise Runners', '🏃', '#ff5fa8', 'Sports', 'A small, friendly running crew. 5–10 km at an easy pace, then idli. Ask to join and say how far you run.', 'vikram', ['vikram'], 86, {
      type: 'private',
      welcome: 'You’re in! Runs are Tue, Thu and Sun at 6am. Check the pinned post for routes.',
      rules: [
        { title: 'Show up or cancel', body: 'If you RSVP, come — or cancel the night before.' },
        { title: 'No one gets left behind', body: 'The group waits at every turn.' },
      ],
    }),
  };

  const post = (id, communityId, authorId, minsAgo, tally, title, body, extra = {}) => ({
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
    votes: votesFor(authorId, tally),
    pinned: false,
    pending: false,
    locked: false,
    removed: null,
    deleted: false,
    reports: [],
    ...extra,
  });

  const posts = {
    'ps-1': post('ps-1', 'cm-hydfood', 'diya', 3 * 60, [10, 1], 'Which place has the best Hyderabadi biryani in 2026? Settle it.', 'Every year we argue, so let’s do it properly. Name the place, the area, and ONE reason. Top answer gets a group food walk this Sunday — I’ll host on Fryyday.', { flair: 'Discussion', pinned: true }),
    'ps-2': post('ps-2', 'cm-hydfood', 'rahul', 9 * 60, [8, 0], 'Found a tiny dosa stall near Ameerpet metro that opens at 6am', 'Ghee podi dosa for ₹60. The uncle remembers your order on day two. Going again Saturday 8am if anyone wants to come — will post a plan.', { flair: 'Hidden gem' }),
    'ps-3': post('ps-3', 'cm-pickle', 'rohit', 2 * 60, [6, 0], 'Need 2 players for doubles — Saturday 7am, Jubilee Hills courts', 'Intermediate level (3.0–3.5). Court is booked, just need two more. Comment with your level!', { flair: 'Looking for players' }),
    'ps-4': post('ps-4', 'cm-pickle', 'sid', 26 * 60, [5, 1], 'Beginner here — which paddle should I buy under ₹3,000?', 'Started playing last month and borrowing paddles is getting awkward. Any recommendations that won’t fall apart?', { flair: 'Question' }),
    'ps-5': post('ps-5', 'cm-walk', 'ananya', 5 * 60, [9, 0], 'Sunrise loop around Durgam Cheruvu — photos from today', 'Eleven of us showed up, mostly strangers. Two people stayed for breakfast and are now planning a trek. This is why I love this group.', { flair: 'Meetup recap', pinned: true }),
    'ps-6': post('ps-6', 'cm-newcity', 'karthik', 30, [4, 0], 'Moved from Pune last week. How do you actually make friends here as an adult?', 'Work is remote, I don’t drink much, and I know nobody. What worked for you?', { flair: 'Question' }),
    'ps-7': post('ps-7', 'cm-newcity', 'vikram', 2 * DAY / MIN, [7, 1], 'Weekly thread: best areas to live for newcomers (2026 edition)', 'Rent, commute, vibe — drop your area and one honest pro and con.', { flair: 'Weekly thread', pinned: true }),
    'ps-8': post('ps-8', 'cm-movies', 'megha', 7 * 60, [6, 3], 'Unpopular opinion: watching movies alone in theatres is underrated', 'No one to negotiate seats or snacks with. I go alone and then meet people from the movie-night plans to discuss after. Best of both.', { flair: 'Hot take' }),
    'ps-9': post('ps-9', 'cm-coffee', 'rahul', 14 * 60, [5, 0], 'Cafés that are actually good for a first meetup (quiet, not too pricey)', 'Starting a list. Rule: you must be able to hear each other talk. Add yours with area.', { flair: 'List' }),
    'ps-10': post('ps-10', 'cm-movies', 'aarav', 40 * 60, [4, 1], 'Group screening of the new Rajamouli film — who’s in?', 'Thinking Friday 9pm show at Prasads. Will create a Fryyday plan once 6 people are in.', { flair: 'Meetup' }),
    'ps-11': post('ps-11', 'cm-run', 'vikram', 20 * 60, [3, 0], 'Routes for this month + where we meet', 'Tue: KBR Park outer loop (6 km). Thu: Necklace Road (8 km). Sun: Gandipet long run (10 km). We meet at the gates at 5:50am.', { flair: 'Meetup', pinned: true }),
  };

  const comment = (id, postId, parentId, authorId, minsAgo, tally, body) => ({
    id,
    postId,
    parentId,
    authorId,
    body,
    createdAt: ago(minsAgo * MIN),
    editedAt: null,
    votes: votesFor(authorId, tally),
    removed: null,
    deleted: false,
    reports: [],
  });

  const comments = {
    'cs-1': comment('cs-1', 'ps-1', null, 'rahul', 170, [7, 0], 'Shah Ghouse, Tolichowki. The rice-to-meat ratio is unmatched and it’s open late.'),
    'cs-2': comment('cs-2', 'ps-1', 'cs-1', 'meera', 160, [5, 0], 'Late-night Shah Ghouse after a movie is a personality trait at this point 😄'),
    'cs-3': comment('cs-3', 'ps-1', null, 'karthik', 150, [5, 2], 'Hot take: Café Bahar. Less oily, better spice. Fight me.'),
    'cs-4': comment('cs-4', 'ps-1', 'cs-3', 'diya', 140, [3, 0], 'Respectfully, this is the correct answer for weekday biryani.'),
    'cs-5': comment('cs-5', 'ps-1', null, 'vikram', 120, [3, 2], 'Pista House for the haleem season, but biryani? Paradise is overrated now.'),
    'cs-6': comment('cs-6', 'ps-3', null, 'sid', 100, [2, 0], 'I’m around 3.0, would love to join!'),
    'cs-7': comment('cs-7', 'ps-3', 'cs-6', 'rohit', 95, [1, 0], 'Perfect, see you there. I’ll create the plan so you can request to join.'),
    'cs-8': comment('cs-8', 'ps-6', null, 'ananya', 20, [4, 0], 'Join one walk with us. Nobody knows anyone at first and that’s the point. Weekend Walkers meets every Sunday.'),
    'cs-9': comment('cs-9', 'ps-6', null, 'megha', 15, [3, 0], 'Movie nights! You don’t have to talk during the movie and you have something to talk about after.'),
    'cs-10': comment('cs-10', 'ps-6', 'cs-9', 'karthik', 10, [1, 0], 'That’s actually a great low-pressure idea. Thanks!'),
    'cs-11': comment('cs-11', 'ps-5', null, 'meera', 280, [3, 0], 'The breakfast after was the best part. Same time next week?'),
    'cs-12': comment('cs-12', 'ps-8', null, 'aarav', 400, [3, 1], 'Agree. Solo for the first watch, group for the rewatch.'),
    'cs-13': comment('cs-13', 'ps-9', null, 'meera', 800, [2, 0], 'Roastery Coffee House, Banjara Hills — quiet upstairs before 5pm.'),
    'cs-14': comment('cs-14', 'ps-2', null, 'sid', 500, [2, 0], 'Count me in for Saturday!'),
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
  if (!raw || typeof raw !== 'object' || ![1, COMMUNITY_VERSION].includes(raw.version)) return null;
  const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
  const arr = (v) => (Array.isArray(v) ? v : []);
  // Only real +1 / −1 votes, one per person.
  const cleanVotes = (v) => Object.fromEntries(Object.entries(obj(v)).filter(([, x]) => x === 1 || x === -1));
  // Version 1 used made-up "base scores". Swap them for real demo votes and add the new demo community.
  const seed = raw.version === 1 ? createCommunitySeed() : null;

  const communities = {};
  for (const [id, c] of Object.entries(obj(raw.communities))) {
    if (!c || typeof c.slug !== 'string' || typeof c.name !== 'string') continue;
    communities[id] = withCommunityDefaults({ ...c, id });
  }
  const posts = {};
  for (const [id, p] of Object.entries(obj(raw.posts))) {
    if (!p || !communities[p.communityId] || typeof p.title !== 'string') continue;
    const { baseScore, ...rest } = p; // eslint-disable-line no-unused-vars
    const votes = seed?.posts[id] ? { ...seed.posts[id].votes, ...cleanVotes(p.votes) } : cleanVotes(p.votes);
    posts[id] = { ...rest, id, votes, pending: !!p.pending, reports: arr(p.reports), body: typeof p.body === 'string' ? p.body : '' };
  }
  const comments = {};
  for (const [id, c] of Object.entries(obj(raw.comments))) {
    if (!c || !posts[c.postId] || typeof c.body !== 'string') continue;
    const { baseScore, ...rest } = c; // eslint-disable-line no-unused-vars
    const votes = seed?.comments[id] ? { ...seed.comments[id].votes, ...cleanVotes(c.votes) } : cleanVotes(c.votes);
    comments[id] = { ...rest, id, votes, reports: arr(c.reports) };
  }
  if (seed) {
    for (const c of Object.values(seed.communities)) {
      if (communities[c.id] || Object.values(communities).some((x) => x.slug === c.slug)) continue;
      communities[c.id] = c;
      for (const p of Object.values(seed.posts)) if (p.communityId === c.id && !posts[p.id]) posts[p.id] = p;
    }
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

/** "1 member", "18.4k members" */
export function membersLabel(c) {
  const n = memberCount(c);
  return `${formatCount(n)} member${n === 1 ? '' : 's'}`;
}

export const SINCE = { day: DAY, week: 7 * DAY, hour: HOUR };
