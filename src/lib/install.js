/**
 * "Install app" support (PWA).
 * Chrome / Edge / Android fire `beforeinstallprompt`; we keep that event and show our own button.
 * iPhone / iPad have no prompt, so the button explains Share → Add to Home Screen instead.
 */
import { useSyncExternalStore } from 'react';

let deferred = null;
let installed = false;
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn());

export const isStandalone = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)')?.matches === true || window.navigator.standalone === true);

export const isIOS = () =>
  typeof navigator !== 'undefined' && (/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferred = e;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    installed = true;
    emit();
  });
}

/** 'installed' | 'ready' (one-tap prompt available) | 'ios' | 'manual' (use the browser menu) */
export function installState() {
  if (installed || isStandalone()) return 'installed';
  if (deferred) return 'ready';
  return isIOS() ? 'ios' : 'manual';
}

/** Opens the browser's install prompt. Resolves 'accepted' | 'dismissed' | 'unavailable'. Never throws. */
export async function promptInstall() {
  if (!deferred) return 'unavailable';
  const e = deferred;
  deferred = null;
  try {
    e.prompt();
    const choice = await e.userChoice;
    emit();
    return choice?.outcome === 'accepted' ? 'accepted' : 'dismissed';
  } catch {
    emit();
    return 'dismissed';
  }
}

const subscribe = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

export function useInstallState() {
  return useSyncExternalStore(subscribe, installState, () => 'manual');
}

/** What to tell someone when there is no one-tap prompt. */
export function installHelp(state) {
  if (state === 'ios') return 'Tap the Share button in Safari, then “Add to Home Screen”.';
  return 'Open your browser menu (⋮) and choose “Install app” or “Add to Home screen”.';
}
