/**
 * Sign in with Google (Google Identity Services).
 *
 * Needs a free OAuth "Web client ID" — see README → "Google login". Put it in `.env` as
 *   VITE_GOOGLE_CLIENT_ID=1234-abc.apps.googleusercontent.com
 * Without it the Google button stays visible but only explains how to switch it on (it never crashes).
 */
export const GOOGLE_CLIENT_ID = String(import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
export const googleEnabled = GOOGLE_CLIENT_ID.length > 0;

const SRC = 'https://accounts.google.com/gsi/client';
let loader = null;

/** Loads Google's script once. Rejects (with a friendly message) when offline or blocked. */
export function loadGoogle() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google);
  if (loader) return loader;
  loader = new Promise((resolve, reject) => {
    const fail = () => {
      loader = null;
      reject(new Error('Couldn’t reach Google. Check your connection and try again.'));
    };
    const existing = document.querySelector(`script[src="${SRC}"]`);
    const s = existing || document.createElement('script');
    s.addEventListener('load', () => (window.google?.accounts?.id ? resolve(window.google) : fail()));
    s.addEventListener('error', fail);
    if (!existing) {
      s.src = SRC;
      s.async = true;
      s.defer = true;
      document.head.appendChild(s);
    }
  });
  return loader;
}

function b64urlToUtf8(part) {
  const b64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
  const bin = atob(b64);
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

/**
 * Reads the signed ID token Google returns. Returns { sub, email, name } or throws.
 * (A real backend must also verify the signature — see BACKEND.md. On-device accounts only need the identity.)
 */
export function readGoogleCredential(jwt) {
  let claims;
  try {
    claims = JSON.parse(b64urlToUtf8(String(jwt).split('.')[1] || ''));
  } catch {
    throw new Error('Google sent something unexpected. Please try again.');
  }
  if (!claims?.sub) throw new Error('Google sent something unexpected. Please try again.');
  if (claims.aud && GOOGLE_CLIENT_ID && claims.aud !== GOOGLE_CLIENT_ID) throw new Error('That Google sign-in was meant for a different app.');
  if (claims.exp && claims.exp * 1000 < Date.now() - 60_000) throw new Error('That Google sign-in expired. Please try again.');
  if (claims.email && claims.email_verified === false) throw new Error('Please use a Google account with a verified email.');
  return { sub: String(claims.sub), email: claims.email || '', name: claims.name || claims.given_name || '' };
}
