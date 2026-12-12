/**
 * Sends a prepared photo (a JPEG data URL from lib/photos.js) to Cloudflare R2 through /api/photos.
 * Falls back to keeping the data URL on the device when there is no Supabase login or the upload fails,
 * so a photo is never lost and the app never throws.
 */
import { supabase } from './supabase';

export const isHostedPhoto = (url) => typeof url === 'string' && url.startsWith('/img/');
export const keyFromUrl = (url) => (isHostedPhoto(url) ? url.slice('/img/'.length) : '');

async function accessToken() {
  if (!supabase) return '';
  try {
    const { data } = await supabase.auth.getSession();
    return data?.session?.access_token || '';
  } catch {
    return '';
  }
}

/** @returns {Promise<{ url: string, hosted: boolean, error?: string }>} */
export async function uploadPhoto(dataUrl, { token, fetchFn = fetch } = {}) {
  const bearer = token ?? (await accessToken());
  if (!bearer || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) return { url: dataUrl, hosted: false };
  try {
    const blob = await (await fetchFn(dataUrl)).blob();
    const res = await fetchFn('/api/photos', { method: 'POST', headers: { authorization: `Bearer ${bearer}`, 'content-type': blob.type || 'image/jpeg' }, body: blob });
    const body = await res.json().catch(() => ({}));
    if (!res.ok || !isHostedPhoto(body.url)) return { url: dataUrl, hosted: false, error: body.error || 'Upload failed.' };
    return { url: body.url, hosted: true };
  } catch {
    return { url: dataUrl, hosted: false, error: 'Couldn’t reach photo storage.' };
  }
}

export async function deletePhoto(url, { token, fetchFn = fetch } = {}) {
  const key = keyFromUrl(url);
  const bearer = token ?? (await accessToken());
  if (!key || !bearer) return false;
  try {
    const res = await fetchFn(`/api/photos?key=${encodeURIComponent(key)}`, { method: 'DELETE', headers: { authorization: `Bearer ${bearer}` } });
    return res.ok;
  } catch {
    return false;
  }
}
