import { describe, expect, it } from 'vitest';
import { installHelp, installState, promptInstall } from '../src/lib/install';

describe('install as an app', () => {
  it('falls back to manual steps when the browser has no prompt', async () => {
    expect(installState()).toBe('manual');
    expect(await promptInstall()).toBe('unavailable');
    expect(installHelp('ios')).toMatch(/Add to Home Screen/);
    expect(installHelp('manual')).toMatch(/Install app/);
  });

  it('uses the browser prompt once it is offered, then reports installed', async () => {
    const e = new Event('beforeinstallprompt', { cancelable: true });
    let prompted = false;
    e.prompt = () => {
      prompted = true;
    };
    e.userChoice = Promise.resolve({ outcome: 'accepted' });
    window.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
    expect(installState()).toBe('ready');
    expect(await promptInstall()).toBe('accepted');
    expect(prompted).toBe(true);
    window.dispatchEvent(new Event('appinstalled'));
    expect(installState()).toBe('installed');
  });
});
