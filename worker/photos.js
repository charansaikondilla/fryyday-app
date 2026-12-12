/**
 * Photo storage on Cloudflare R2, behind Supabase login.
 *
 * Cloudflare Pages bindings / variables (Settings → Bindings / Variables):
 *   PHOTOS             R2 bucket binding (e.g. bucket "fryyday-photos")
 *   SUPABASE_URL       https://xxxx.supabase.co
 *   SUPABASE_ANON_KEY  the anon / publishable key (public; never the service_role key)
 *
 * Routes:  POST /api/photos            (Bearer <supabase access token>, body = image)  → { key, url }
 *          DELETE /api/photos?key=...  (only your own photos)
 *          GET /img/<user id>/<file>   public, cached for a year
 */
export const MAX_BYTES = 1.5 * 1024 * 1024;
export const MAX_PER_USER = 10;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KEY = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.(jpg|png|webp)$/i;

const json = (body, status = 200, extra = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...extra } });

/** The real image type from its first bytes (never trust the Content-Type header). */
export function sniffImage(bytes) {
  const b = bytes;
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', type: 'image/jpeg' };
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: 'png', type: 'image/png' };
  if (b.length > 12 && String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP') return { ext: 'webp', type: 'image/webp' };
  return null;
}

/** Asks Supabase who this token belongs to. Returns the user id, or null. */
export async function userFromToken(env, token, fetchFn = fetch) {
  const base = String(env.SUPABASE_URL || '');
  if (!/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(base) || !env.SUPABASE_ANON_KEY || !token) return null;
  try {
    const res = await fetchFn(`${base}/auth/v1/user`, { headers: { apikey: env.SUPABASE_ANON_KEY, authorization: `Bearer ${token}` } });
    if (!res.ok) return null;
    const id = (await res.json())?.id;
    return typeof id === 'string' && UUID.test(id) ? id.toLowerCase() : null;
  } catch {
    return null;
  }
}

const bearer = (request) => (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();

export async function handlePhotos(request, env, fetchFn = fetch) {
  if (!env.PHOTOS) return json({ error: 'Photo storage is not set up yet.' }, 503);
  const userId = await userFromToken(env, bearer(request), fetchFn);
  if (!userId) return json({ error: 'Please log in again.' }, 401);

  if (request.method === 'POST') {
    const length = Number(request.headers.get('content-length') || 0);
    if (length > MAX_BYTES) return json({ error: 'That photo is too large.' }, 413);
    const bytes = new Uint8Array(await request.arrayBuffer());
    if (bytes.length === 0) return json({ error: 'No photo received.' }, 400);
    if (bytes.length > MAX_BYTES) return json({ error: 'That photo is too large.' }, 413);
    const kind = sniffImage(bytes);
    if (!kind) return json({ error: 'Only JPG, PNG or WebP photos are accepted.' }, 415);

    const existing = await env.PHOTOS.list({ prefix: `${userId}/`, limit: MAX_PER_USER + 1 });
    if (existing.objects.length >= MAX_PER_USER) return json({ error: `You can keep up to ${MAX_PER_USER} photos. Remove one first.` }, 409);

    const key = `${userId}/${crypto.randomUUID()}.${kind.ext}`;
    await env.PHOTOS.put(key, bytes, { httpMetadata: { contentType: kind.type, cacheControl: 'public, max-age=31536000, immutable' } });
    return json({ key, url: `/img/${key}` }, 201);
  }

  if (request.method === 'DELETE') {
    const key = new URL(request.url).searchParams.get('key') || '';
    if (!KEY.test(key) || !key.toLowerCase().startsWith(`${userId}/`)) return json({ error: 'Not your photo.' }, 403);
    await env.PHOTOS.delete(key);
    return json({ ok: true });
  }

  return json({ error: 'Method not allowed.' }, 405, { allow: 'POST, DELETE' });
}

export async function handleImage(request, env) {
  if (!env.PHOTOS) return new Response('Photo storage is not set up yet.', { status: 503 });
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
  const key = decodeURIComponent(new URL(request.url).pathname.replace(/^\/img\//, ''));
  if (!KEY.test(key)) return new Response('Not found', { status: 404 });
  const obj = await env.PHOTOS.get(key);
  if (!obj) return new Response('Not found', { status: 404 });
  const headers = new Headers({
    'content-type': obj.httpMetadata?.contentType || 'image/jpeg',
    'cache-control': 'public, max-age=31536000, immutable',
    'x-content-type-options': 'nosniff',
    etag: obj.httpEtag || '',
  });
  return new Response(request.method === 'HEAD' ? null : obj.body, { headers });
}
