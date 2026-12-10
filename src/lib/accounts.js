/**
 * On-device accounts for Fryyday (until the real backend exists — see BACKEND.md).
 *
 * - An account is a phone number + password. Passwords are never stored: only a salted,
 *   stretched SHA-256 hash.
 * - Each account keeps its own app data under `fryyday:state:<accountId>`.
 * - Accounts live in this browser only. Moving to Supabase Auth later replaces this file.
 */
import { load, remove, save } from './storage';

const ACCOUNTS_KEY = 'fryyday:accounts';
const ROUNDS = 2000;

export const MIN_PASSWORD = 6;

export const stateKeyFor = (accountId) => (accountId ? `fryyday:state:${accountId}` : 'fryyday:state');

/* ---------- SHA-256 (pure JS, works on http:// LAN dev too, where crypto.subtle is missing) ---------- */

const K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3,
  0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174, 0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967, 0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13,
  0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208,
  0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

export function sha256Hex(text) {
  const bytes = new TextEncoder().encode(text);
  const bitLen = bytes.length * 8;
  const padded = new Uint8Array(((bytes.length + 9 + 63) >> 6) << 6);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(bitLen / 0x100000000));
  view.setUint32(padded.length - 4, bitLen >>> 0);

  const H = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
  const W = new Uint32Array(64);
  const rotr = (x, n) => (x >>> n) | (x << (32 - n));

  for (let off = 0; off < padded.length; off += 64) {
    for (let i = 0; i < 16; i++) W[i] = view.getUint32(off + i * 4);
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(W[i - 15], 7) ^ rotr(W[i - 15], 18) ^ (W[i - 15] >>> 3);
      const s1 = rotr(W[i - 2], 17) ^ rotr(W[i - 2], 19) ^ (W[i - 2] >>> 10);
      W[i] = (W[i - 16] + s0 + W[i - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K[i] + W[i]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + t1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (t1 + t2) >>> 0;
    }
    H[0] += a;
    H[1] += b;
    H[2] += c;
    H[3] += d;
    H[4] += e;
    H[5] += f;
    H[6] += g;
    H[7] += h;
  }
  return Array.from(H, (x) => x.toString(16).padStart(8, '0')).join('');
}

function hashPassword(password, salt) {
  let h = sha256Hex(`${salt}:${password}`);
  for (let i = 0; i < ROUNDS; i++) h = sha256Hex(`${salt}${h}`);
  return h;
}

function randomSalt() {
  const a = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(a);
  else for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256);
  return Array.from(a, (x) => x.toString(16).padStart(2, '0')).join('');
}

/* ---------- registry ---------- */

function all() {
  const list = load(ACCOUNTS_KEY, []);
  return Array.isArray(list) ? list : [];
}

/** Every account on this device, oldest first, with its saved display name (never passwords). */
export function listAccounts() {
  return all()
    .filter((a) => a && typeof a.id === 'string')
    .sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0))
    .map((a) => {
      const saved = load(stateKeyFor(a.id), null);
      const name = saved?.user?.name?.trim() || '';
      return { id: a.id, phone: a.phone || '', email: a.google?.email || '', createdAt: a.createdAt || 0, name };
    });
}

export function findByPhone(phone) {
  return all().find((a) => a.phone === phone) || null;
}

export function passwordProblem(password) {
  if (!password || password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) return 'Mix letters and numbers.';
  return '';
}

/** @returns {{ ok: true, account } | { ok: false, field: 'phone' | 'password', error: string }} */
export function createAccount(phone, password) {
  if (findByPhone(phone)) return { ok: false, field: 'phone', error: 'This number already has an account. Log in instead.' };
  const problem = passwordProblem(password);
  if (problem) return { ok: false, field: 'password', error: problem };
  const salt = randomSalt();
  const account = { id: `acc-${salt.slice(0, 12)}`, phone, salt, hash: hashPassword(password, salt), createdAt: Date.now() };
  if (!save(ACCOUNTS_KEY, [...all(), account])) return { ok: false, field: 'password', error: 'Couldn’t save on this device. Free up storage and try again.' };
  return { ok: true, account };
}

/** @returns {{ ok: true, account } | { ok: false, field: 'phone' | 'password', error: string }} */
export function verifyLogin(phone, password) {
  const account = findByPhone(phone);
  if (!account) return { ok: false, field: 'phone', error: 'No account with this number yet. Sign up instead.' };
  if (hashPassword(password, account.salt) !== account.hash) return { ok: false, field: 'password', error: 'Wrong password. Try again.' };
  return { ok: true, account };
}

export function changePassword(accountId, current, next) {
  const list = all();
  const acc = list.find((a) => a.id === accountId);
  if (!acc) return { ok: false, error: 'Account not found on this device.' };
  if (!acc.hash) return { ok: false, error: 'This account signs in with Google, so it has no password.' };
  if (hashPassword(current, acc.salt) !== acc.hash) return { ok: false, error: 'Current password is wrong.' };
  const problem = passwordProblem(next);
  if (problem) return { ok: false, error: problem };
  acc.salt = randomSalt();
  acc.hash = hashPassword(next, acc.salt);
  save(ACCOUNTS_KEY, list);
  return { ok: true };
}

export function deleteAccountRecord(accountId) {
  save(
    ACCOUNTS_KEY,
    all().filter((a) => a.id !== accountId),
  );
  remove(stateKeyFor(accountId));
}

/* ---------- Google sign-in ---------- */

export function findByGoogle(sub) {
  return sub ? all().find((a) => a.google?.sub === sub) || null : null;
}

/**
 * Find or create the account for a verified Google identity ({ sub, email, name }).
 * @returns {{ ok: true, account, isNew: boolean } | { ok: false, error: string }}
 */
export function googleAccount(profile) {
  if (!profile?.sub) return { ok: false, error: 'Google did not return an account. Please try again.' };
  const existing = findByGoogle(profile.sub);
  if (existing) return { ok: true, account: existing, isNew: false };
  const salt = randomSalt();
  const account = { id: `acc-${salt.slice(0, 12)}`, phone: '', google: { sub: profile.sub, email: profile.email || '' }, createdAt: Date.now() };
  if (!save(ACCOUNTS_KEY, [...all(), account])) return { ok: false, error: 'Couldn’t save on this device. Free up storage and try again.' };
  return { ok: true, account, isNew: true };
}
