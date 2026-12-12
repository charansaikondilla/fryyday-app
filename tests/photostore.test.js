import { describe, it, expect, vi } from 'vitest';
import { handlePhotos, handleImage, sniffImage, MAX_BYTES, MAX_PER_USER } from '../worker/photos';
import { uploadPhoto, deletePhoto, isHostedPhoto, keyFromUrl } from '../src/lib/photoStore';

const USER = '11111111-2222-3333-4444-555555555555';
const OTHER = '99999999-2222-3333-4444-555555555555';
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, ...Array(200).fill(1)]);

function fakeBucket(seed = {}) {
  const store = new Map(Object.entries(seed));
  return {
    store,
    list: async ({ prefix }) => ({ objects: [...store.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) }),
    put: async (k, v, o) => store.set(k, { v, o }),
    delete: async (k) => store.delete(k),
    get: async (k) => (store.has(k) ? { body: 'BODY', httpEtag: '"e"', httpMetadata: { contentType: 'image/jpeg' } } : null),
  };
}
const authOk = (id = USER) => vi.fn(async () => new Response(JSON.stringify({ id }), { status: 200 }));
const env = (bucket) => ({ PHOTOS: bucket, SUPABASE_URL: 'https://abc.supabase.co', SUPABASE_ANON_KEY: 'anon'.repeat(8) });
const post = (body, token = 't') => new Request('https://x.dev/api/photos', { method: 'POST', headers: token ? { authorization: `Bearer ${token}` } : {}, body });

describe('sniffImage', () => {
  it('detects by bytes, not by header', () => {
    expect(sniffImage(JPEG).ext).toBe('jpg');
    expect(sniffImage(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0])).ext).toBe('png');
    expect(sniffImage(new TextEncoder().encode('RIFF....WEBPxxxx')).ext).toBe('webp');
    expect(sniffImage(new TextEncoder().encode('<svg onload=alert(1)>'))).toBeNull();
    expect(sniffImage(new Uint8Array())).toBeNull();
  });
});

describe('POST /api/photos', () => {
  it('stores a valid photo in the user’s own folder', async () => {
    const b = fakeBucket();
    const res = await handlePhotos(post(JPEG), env(b), authOk());
    expect(res.status).toBe(201);
    const { key, url } = await res.json();
    expect(key.startsWith(`${USER}/`)).toBe(true);
    expect(url).toBe(`/img/${key}`);
    expect(b.store.get(key).o.httpMetadata.contentType).toBe('image/jpeg');
  });
  it('rejects: no/invalid login, not an image, empty, too big, over quota, no bucket', async () => {
    const b = fakeBucket();
    expect((await handlePhotos(post(JPEG, ''), env(b), authOk())).status).toBe(401);
    expect((await handlePhotos(post(JPEG), env(b), vi.fn(async () => new Response('', { status: 401 })))).status).toBe(401);
    expect((await handlePhotos(post(new TextEncoder().encode('<svg/>')), env(b), authOk())).status).toBe(415);
    expect((await handlePhotos(post(new Uint8Array()), env(b), authOk())).status).toBe(400);
    expect((await handlePhotos(post(new Uint8Array(MAX_BYTES + 1)), env(b), authOk())).status).toBe(413);
    const full = fakeBucket(Object.fromEntries(Array.from({ length: MAX_PER_USER }, (_, i) => [`${USER}/${i}`, 1])));
    expect((await handlePhotos(post(JPEG), env(full), authOk())).status).toBe(409);
    expect((await handlePhotos(post(JPEG), { ...env(b), PHOTOS: undefined }, authOk())).status).toBe(503);
    expect(b.store.size).toBe(0);
  });
  it('never trusts a bad SUPABASE_URL or a non-UUID user id', async () => {
    const b = fakeBucket();
    expect((await handlePhotos(post(JPEG), { ...env(b), SUPABASE_URL: 'http://evil.com' }, authOk())).status).toBe(401);
    expect((await handlePhotos(post(JPEG), env(b), authOk('../admin'))).status).toBe(401);
  });
});

describe('DELETE and GET', () => {
  const mine = `${USER}/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.jpg`;
  const theirs = `${OTHER}/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee.jpg`;
  const del = (k) => new Request(`https://x.dev/api/photos?key=${encodeURIComponent(k)}`, { method: 'DELETE', headers: { authorization: 'Bearer t' } });
  it('deletes only your own photos', async () => {
    const b = fakeBucket({ [mine]: 1, [theirs]: 1 });
    expect((await handlePhotos(del(theirs), env(b), authOk())).status).toBe(403);
    expect((await handlePhotos(del('../../etc/passwd'), env(b), authOk())).status).toBe(403);
    expect((await handlePhotos(del(mine), env(b), authOk())).status).toBe(200);
    expect([...b.store.keys()]).toEqual([theirs]);
  });
  it('serves photos with a year-long cache, and 404s bad paths', async () => {
    const b = fakeBucket({ [mine]: 1 });
    const ok = await handleImage(new Request(`https://x.dev/img/${mine}`), env(b));
    expect(ok.status).toBe(200);
    expect(ok.headers.get('cache-control')).toContain('immutable');
    expect(ok.headers.get('x-content-type-options')).toBe('nosniff');
    expect((await handleImage(new Request('https://x.dev/img/../secret'), env(b))).status).toBe(404);
    expect((await handleImage(new Request(`https://x.dev/img/${theirs}`), env(b))).status).toBe(404);
  });
});

describe('client photoStore', () => {
  const dataUrl = 'data:image/jpeg;base64,/9j/4AAQ';
  it('uploads and returns the hosted url', async () => {
    const f = vi.fn(async (u) => (u === dataUrl ? new Response(new Blob([JPEG], { type: 'image/jpeg' })) : new Response(JSON.stringify({ url: '/img/u/p.jpg' }), { status: 201 })));
    expect(await uploadPhoto(dataUrl, { token: 't', fetchFn: f })).toEqual({ url: '/img/u/p.jpg', hosted: true });
  });
  it('keeps the photo on the device when logged out, offline or refused', async () => {
    expect(await uploadPhoto(dataUrl, { token: '', fetchFn: vi.fn() })).toEqual({ url: dataUrl, hosted: false });
    const off = vi.fn(async () => { throw new Error('offline'); });
    expect((await uploadPhoto(dataUrl, { token: 't', fetchFn: off })).hosted).toBe(false);
    const no = vi.fn(async (u) => (u === dataUrl ? new Response(new Blob(['x'])) : new Response(JSON.stringify({ error: 'full' }), { status: 409 })));
    expect(await uploadPhoto(dataUrl, { token: 't', fetchFn: no })).toMatchObject({ url: dataUrl, hosted: false, error: 'full' });
  });
  it('delete helpers', async () => {
    expect(isHostedPhoto('/img/a/b.jpg')).toBe(true);
    expect(isHostedPhoto('data:image/jpeg;base64,xx')).toBe(false);
    expect(keyFromUrl('/img/a/b.jpg')).toBe('a/b.jpg');
    expect(await deletePhoto('data:x', { token: 't', fetchFn: vi.fn() })).toBe(false);
    expect(await deletePhoto('/img/a/b.jpg', { token: 't', fetchFn: vi.fn(async () => new Response('{}')) })).toBe(true);
  });
});
