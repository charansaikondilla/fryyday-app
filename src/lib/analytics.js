/**
 * Analytics: Google Analytics 4, Microsoft Clarity and Meta Pixel.
 *
 * - Each one is OFF until its ID is set in .env (VITE_GA_ID, VITE_CLARITY_ID, VITE_META_PIXEL_ID).
 * - Nothing loads until the visitor presses "Accept" on the consent banner (choice is remembered).
 * - Only page paths and a few event names are sent — never names, phone numbers, emails, photos or chat text.
 */
import { load, save } from './storage';

const GA_ID = String(import.meta.env.VITE_GA_ID || '').trim();
const CLARITY_ID = String(import.meta.env.VITE_CLARITY_ID || '').trim();
const META_ID = String(import.meta.env.VITE_META_PIXEL_ID || '').trim();
const KEY = 'fryyday:analytics-consent'; // 'granted' | 'denied' | null

export const analyticsConfigured = Boolean(GA_ID || CLARITY_ID || META_ID);
export const getConsent = () => load(KEY, null);

let started = false;

function addScript(src) {
  const s = document.createElement('script');
  s.async = true;
  s.src = src;
  document.head.appendChild(s);
}

function startGA() {
  if (!GA_ID || !/^G-[A-Z0-9]+$/i.test(GA_ID)) return;
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() {
    window.dataLayer.push(arguments); // eslint-disable-line prefer-rest-params
  };
  window.gtag('js', new Date());
  window.gtag('config', GA_ID, { send_page_view: false, anonymize_ip: true });
  addScript(`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_ID)}`);
}

function startClarity() {
  if (!CLARITY_ID || !/^[a-z0-9]+$/i.test(CLARITY_ID)) return;
  window.clarity =
    window.clarity ||
    function clarity() {
      (window.clarity.q = window.clarity.q || []).push(arguments); // eslint-disable-line prefer-rest-params
    };
  addScript(`https://www.clarity.ms/tag/${encodeURIComponent(CLARITY_ID)}`);
}

function startMeta() {
  if (!META_ID || !/^\d+$/.test(META_ID)) return;
  if (!window.fbq) {
    const n = (window.fbq = function fbq() {
      if (n.callMethod) n.callMethod.apply(n, arguments); // eslint-disable-line prefer-rest-params
      else n.queue.push(arguments); // eslint-disable-line prefer-rest-params
    });
    if (!window._fbq) window._fbq = n;
    n.push = n;
    n.loaded = true;
    n.version = '2.0';
    n.queue = [];
    addScript('https://connect.facebook.net/en_US/fbevents.js');
  }
  window.fbq('init', META_ID);
}

/** Records the visitor's choice. Granting starts the trackers; denying stops anything further. */
export function setConsent(granted) {
  save(KEY, granted ? 'granted' : 'denied');
  if (granted) startAnalytics();
  else if (started) {
    if (window.clarity) window.clarity('consent', false);
    if (GA_ID) window[`ga-disable-${GA_ID}`] = true;
    if (window.fbq) window.fbq('consent', 'revoke');
  }
}

export function startAnalytics() {
  if (getConsent() !== 'granted' || !analyticsConfigured) return;
  if (started) {
    if (GA_ID) window[`ga-disable-${GA_ID}`] = false;
    if (window.clarity) window.clarity('consent', true);
    if (window.fbq) window.fbq('consent', 'grant');
    return;
  }
  started = true;
  try {
    startGA();
    startClarity();
    startMeta();
  } catch {
    /* analytics must never break the app */
  }
}

const allowed = () => started && getConsent() === 'granted';

export function trackPage(path) {
  if (!allowed()) return;
  try {
    const clean = String(path || '/').replace(/[?#].*$/, '');
    window.gtag?.('event', 'page_view', { page_path: clean, page_location: `${location.origin}${location.pathname}#${clean}` });
    window.fbq?.('track', 'PageView');
  } catch {
    /* ignore */
  }
}

/** trackEvent('sign_up', { method: 'google' }) — keep params free of personal data. */
export function trackEvent(name, params = {}) {
  if (!allowed()) return;
  try {
    window.gtag?.('event', name, params);
    window.clarity?.('event', name);
    const meta = { sign_up: 'CompleteRegistration', plan_publish: 'Lead', join_request: 'Contact' }[name];
    if (meta) window.fbq?.('track', meta);
    else window.fbq?.('trackCustom', name, params);
  } catch {
    /* ignore */
  }
}
