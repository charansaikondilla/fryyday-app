import { describe, it, expect, vi, beforeEach } from 'vitest';

async function fresh(env = {}) {
  vi.resetModules();
  for (const k of ['VITE_GA_ID', 'VITE_CLARITY_ID', 'VITE_META_PIXEL_ID']) vi.stubEnv(k, env[k] || '');
  document.head.innerHTML = '';
  delete window.gtag; delete window.dataLayer; delete window.fbq; delete window._fbq; delete window.clarity;
  return import('../src/lib/analytics');
}
beforeEach(() => vi.unstubAllEnvs());

describe('analytics consent gating', () => {
  it('does nothing when unconfigured', async () => {
    const a = await fresh();
    expect(a.analyticsConfigured).toBe(false);
    a.setConsent(true);
    expect(document.head.querySelectorAll('script')).toHaveLength(0);
  });
  it('loads nothing before consent, everything after', async () => {
    const a = await fresh({ VITE_GA_ID: 'G-ABC123', VITE_CLARITY_ID: 'abc123', VITE_META_PIXEL_ID: '12345' });
    a.startAnalytics();
    expect(document.head.querySelectorAll('script')).toHaveLength(0);
    a.setConsent(true);
    expect(document.head.querySelectorAll('script')).toHaveLength(3);
    a.setConsent(true); // idempotent
    expect(document.head.querySelectorAll('script')).toHaveLength(3);
  });
  it('denied consent never loads; tracking is a no-op', async () => {
    const a = await fresh({ VITE_GA_ID: 'G-ABC123' });
    a.setConsent(false);
    a.trackPage('/x'); a.trackEvent('sign_up');
    expect(document.head.querySelectorAll('script')).toHaveLength(0);
    expect(window.dataLayer).toBeUndefined();
  });
  it('strips query/hash from page paths and revoking disables GA', async () => {
    const a = await fresh({ VITE_GA_ID: 'G-ABC123' });
    a.setConsent(true);
    window.gtag = vi.fn();
    a.trackPage('/plan/1?phone=999#x');
    expect(window.gtag.mock.calls[0][2].page_path).toBe('/plan/1');
    a.setConsent(false);
    expect(window['ga-disable-G-ABC123']).toBe(true);
    window.gtag.mockClear();
    a.trackEvent('x');
    expect(window.gtag).not.toHaveBeenCalled();
  });
  it('rejects malformed IDs (no script injection)', async () => {
    const a = await fresh({ VITE_GA_ID: 'G-1"><script>', VITE_CLARITY_ID: 'a/b', VITE_META_PIXEL_ID: 'abc' });
    a.setConsent(true);
    expect(document.head.querySelectorAll('script')).toHaveLength(0);
  });
});
