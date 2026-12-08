import { IMG } from './images';
import { PEOPLE } from './catalog';

/**
 * Full profile details for the People (swipe) deck and the person profile screen.
 * `likesYou` decides whether a right swipe becomes a match (demo data).
 */
export const PROFILES = {
  ananya: {
    age: 26,
    job: 'UX Researcher at a fintech startup',
    school: 'NIFT Hyderabad',
    lookingFor: 'Coffee buddies & new friends',
    languages: ['English', 'Telugu', 'Hindi'],
    photos: ['av-ananya', 'latte-closeup', 'sunset-walk'],
    km: 1.2,
    verified: true,
    likesYou: true,
    prompts: [
      { q: 'My perfect Sunday', a: 'A slow filter coffee, a long walk around KBR Park and zero notifications.' },
      { q: 'I’ll know we vibe if', a: 'You have a strong opinion on the best café in Jubilee Hills.' },
    ],
    icebreaker: 'Hey! I saw you like coffee too ☕ Which café is your go-to?',
  },
  rahul: {
    age: 28,
    job: 'Product Designer',
    school: 'IIT Hyderabad',
    lookingFor: 'Weekend plans & good conversations',
    languages: ['English', 'Hindi'],
    photos: ['av-rahul', 'people-coffee', 'cafe-terrace'],
    km: 2.4,
    verified: true,
    likesYou: true,
    prompts: [
      { q: 'A green flag I look for', a: 'People who show up on time and stay curious.' },
      { q: 'Typical weekend', a: 'Sketching at a café, then hunting the best biryani in town.' },
    ],
    icebreaker: 'Hi! Up for a filter coffee this week? I know a great spot in Banjara Hills.',
  },
  meera: {
    age: 25,
    job: 'Content Strategist',
    school: 'University of Hyderabad',
    lookingFor: 'Walking partners & foodies',
    languages: ['English', 'Marathi', 'Hindi'],
    photos: ['av-meera', 'sunset-stroll', 'people-food'],
    km: 3.1,
    verified: true,
    likesYou: false,
    prompts: [
      { q: 'You’ll find me', a: 'Chasing sunsets at Durgam Cheruvu with street food in hand.' },
      { q: 'Best travel story', a: 'Missed a train in Hampi and ended up at the best sunrise of my life.' },
    ],
    icebreaker: 'Hey! Sunset walk this weekend? 🌅',
  },
  rohit: {
    age: 29,
    job: 'Software Engineer',
    school: 'BITS Pilani, Hyderabad',
    lookingFor: 'Pickleball partners',
    languages: ['English', 'Malayalam'],
    photos: ['av-rohit', 'pickleball-player', 'pickleball-court'],
    km: 1.8,
    verified: false,
    likesYou: true,
    prompts: [
      { q: 'Challenge me to', a: 'A pickleball rally. Loser buys coffee.' },
      { q: 'Currently listening to', a: 'Three podcasts at once. Ask me for recommendations.' },
    ],
    icebreaker: 'Yo! Pickleball doubles on Saturday morning? 🏓',
  },
  megha: {
    age: 27,
    job: 'Book Editor',
    school: 'Osmania University',
    lookingFor: 'Board game nights & book clubs',
    languages: ['English', 'Hindi', 'Bengali'],
    photos: ['av-megha', 'cafe-table', 'friends-cafe'],
    km: 4.0,
    verified: true,
    likesYou: true,
    prompts: [
      { q: 'Unpopular opinion', a: 'Breakfast is the best meal and it should last till noon.' },
      { q: 'Last great book', a: 'Anything by Ruskin Bond on a rainy day.' },
    ],
    icebreaker: 'Hi! Board games and a big breakfast — are you in? 🎲',
  },
  karthik: {
    age: 30,
    job: 'Marathon runner & Data Analyst',
    school: 'NIT Warangal',
    lookingFor: 'Running crew & movie buddies',
    languages: ['English', 'Tamil', 'Telugu'],
    photos: ['av-karthik', 'park-path', 'people-movies'],
    km: 5.2,
    verified: true,
    likesYou: false,
    prompts: [
      { q: 'My ideal day', a: '6 AM run, long nap, late-night movie. Repeat.' },
      { q: 'Movie I can quote fully', a: 'Ask me and find out 🎬' },
    ],
    icebreaker: 'Hey! Late-night movie this Friday?',
  },
  sid: {
    age: 27,
    job: 'Travel Photographer',
    school: 'JNAFAU',
    lookingFor: 'Explorers & storytellers',
    languages: ['English', 'Hindi', 'Punjabi'],
    photos: ['av-sid', 'evening-walk', 'park-walk-group'],
    km: 1.5,
    verified: true,
    likesYou: true,
    prompts: [
      { q: 'Two truths and a lie', a: 'I’ve been to 14 states, I hate chai, I once got lost in Ladakh.' },
      { q: 'Let’s go to', a: 'The Golconda Fort light show, then late-night Irani chai.' },
    ],
    icebreaker: 'Hey! Got a story for me? I’ll trade you one from Ladakh 🏔️',
  },
  vikram: {
    age: 31,
    job: 'Chef',
    school: 'IHM Hyderabad',
    lookingFor: 'Food trails & coffee chats',
    languages: ['English', 'Bengali', 'Hindi'],
    photos: ['av-vikram', 'tile-food', 'people-food'],
    km: 2.9,
    verified: true,
    likesYou: false,
    prompts: [
      { q: 'I’m known for', a: 'Ranking every biryani in Hyderabad. The list is long.' },
      { q: 'Dinner with anyone', a: 'My grandmother — her recipes are still a mystery.' },
    ],
    icebreaker: 'Hi! Want my top 3 biryani spots? 🍛',
  },
  ananyaR: {
    age: 24,
    job: 'Marketing Associate',
    school: 'St. Francis College',
    lookingFor: 'Brunch dates & concerts',
    languages: ['English', 'Telugu'],
    photos: ['av-ananya-reddy', 'latte-table', 'coffee-crew'],
    km: 6.1,
    verified: false,
    likesYou: true,
    prompts: [
      { q: 'Best brunch spot', a: 'Tell me yours and I’ll tell you mine.' },
      { q: 'On repeat', a: 'Indie playlists and live gigs on weekends.' },
    ],
    icebreaker: 'Hey! Brunch this Sunday? 🥞',
  },
  rohan: {
    age: 28,
    job: 'Sound Engineer',
    school: 'Hyderabad Central University',
    lookingFor: 'Lakeside walks & music lovers',
    languages: ['English', 'Hindi'],
    photos: ['av-rohan', 'park-friends', 'sunset-walk'],
    km: 7.4,
    verified: true,
    likesYou: false,
    prompts: [
      { q: 'My walk-up song', a: 'Something loud. Always something loud.' },
      { q: 'Perfect evening', a: 'Hussain Sagar walk, headphones on, good company.' },
    ],
    icebreaker: 'Hey! Swap playlists? 🎧',
  },
  meeraI: {
    age: 26,
    job: 'Architect',
    school: 'SPA Vijayawada',
    lookingFor: 'Long lunches & book swaps',
    languages: ['English', 'Tamil', 'Kannada'],
    photos: ['av-meera-iyer', 'cafe-checkin', 'latte-evening'],
    km: 3.6,
    verified: true,
    likesYou: true,
    prompts: [
      { q: 'A building I love', a: 'Chowmahalla Palace — every corner is a story.' },
      { q: 'Book swap offer', a: 'I’ll lend you my favourite if you lend me yours.' },
    ],
    icebreaker: 'Hi! Long lunch and a book swap? 📚',
  },
  aarav: {
    age: 29,
    job: 'Startup Founder',
    school: 'ISB Hyderabad',
    lookingFor: 'Pickleball & coffee meetups',
    languages: ['English', 'Malayalam', 'Hindi'],
    photos: ['av-aarav', 'people-pickleball', 'daily-bean'],
    km: 1.1,
    verified: true,
    likesYou: true,
    prompts: [
      { q: 'Paddle or coffee?', a: 'Both, in that order.' },
      { q: 'I’m weirdly good at', a: 'Finding parking in Jubilee Hills on a Saturday.' },
    ],
    icebreaker: 'Hey! Pickleball then coffee? 🏓☕',
  },
  diya: {
    age: 25,
    job: 'Film Critic & Writer',
    school: 'Annapurna Film School',
    lookingFor: 'Movie nights',
    languages: ['English', 'Hindi', 'Gujarati'],
    photos: ['av-diya', 'popcorn', 'tile-movies'],
    km: 2.2,
    verified: true,
    likesYou: false,
    prompts: [
      { q: 'Hot take', a: 'Popcorn without butter is a crime.' },
      { q: 'Best film this year', a: 'Debate me over popcorn 🍿' },
    ],
    icebreaker: 'Hi! First-day-first-show this Friday? 🍿',
  },
  karthikR: {
    age: 27,
    job: 'Civil Engineer',
    school: 'JNTU Hyderabad',
    lookingFor: 'Weekend trips & walks',
    languages: ['English', 'Telugu', 'Kannada'],
    photos: ['av-karthik-rao', 'sunset-stroll', 'park-path'],
    km: 4.4,
    verified: false,
    likesYou: true,
    prompts: [
      { q: 'Next weekend trip', a: 'Ananthagiri Hills. Want in?' },
      { q: 'Simple pleasures', a: 'Roadside chai after a long drive.' },
    ],
    icebreaker: 'Hey! Weekend trip to Ananthagiri? 🌄',
  },
};

const DEFAULT_PROFILE = {
  age: null,
  job: '',
  school: '',
  lookingFor: 'New friends nearby',
  languages: ['English'],
  photos: [],
  km: 3,
  verified: false,
  likesYou: false,
  prompts: [],
  icebreaker: 'Hi! 👋',
};

/** A member's full profile (catalog basics + rich details), or null if unknown. */
export function personDetails(id) {
  const base = PEOPLE[id];
  if (!base) return null;
  const extra = { ...DEFAULT_PROFILE, ...(PROFILES[id] || {}) };
  const photos = extra.photos.map((k) => IMG[k]).filter(Boolean);
  if (!photos.length && base.avatar) photos.push(base.avatar);
  return { ...base, ...extra, photos };
}

/** Everyone who can show up in the People deck. */
export const DECK_IDS = Object.keys(PROFILES);
