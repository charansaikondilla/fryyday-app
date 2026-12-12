import { describe, it, expect, vi } from 'vitest';
import { cx, uid, initials, firstName, clamp, pick, mapsUrl, planToIcs, shareOrCopy, copyText, haptic } from '../src/lib/utils';
import { personEmoji, ACTIVITY_EMOJI } from '../src/lib/emoji';
import { load, save, remove } from '../src/lib/storage';

describe('utils', () => {
  it('cx', () => expect(cx('a', false, null, 'b', undefined, 0)).toBe('a b'));
  it('uid is unique', () => expect(new Set(Array.from({ length: 500 }, () => uid('p'))).size).toBe(500));
  it('initials/firstName', () => {
    expect(initials('  ada  lovelace byron')).toBe('AL');
    expect(initials()).toBe('');
    expect(firstName('Ada Lovelace')).toBe('Ada');
    expect(firstName('')).toBe('');
  });
  it('clamp/pick', () => {
    expect(clamp(5, 0, 3)).toBe(3);
    expect(clamp(-1, 0, 3)).toBe(0);
    expect([1, 2, 3]).toContain(pick([1, 2, 3]));
  });
  it('mapsUrl encodes', () => expect(mapsUrl('a b&c')).toContain('a%20b%26c'));
  it('planToIcs is valid-looking', () => {
    const ics = planToIcs({ id: 'p1', start: Date.UTC(2026, 0, 2, 3, 4, 5), title: 'T', venue: 'V', area: 'A', about: 'x\ny' });
    expect(ics).toContain('DTSTART:20260102T030405Z');
    expect(ics).toContain('DTEND:20260102T043405Z');
    expect(ics).toContain('DESCRIPTION:x y');
    expect(ics.startsWith('BEGIN:VCALENDAR')).toBe(true);
    expect(ics.endsWith('END:VCALENDAR')).toBe(true);
  });
  it('shareOrCopy: shared, cancelled, copied, failed', async () => {
    navigator.share = vi.fn().mockResolvedValue();
    expect(await shareOrCopy({ url: 'u' })).toBe('shared');
    navigator.share = vi.fn().mockRejectedValue(Object.assign(new Error(), { name: 'AbortError' }));
    expect(await shareOrCopy({ url: 'u' })).toBe('cancelled');
    delete navigator.share;
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockResolvedValue() }, configurable: true });
    expect(await shareOrCopy({ url: 'u' })).toBe('copied');
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    document.execCommand = vi.fn(() => false);
    expect(await copyText('x')).toBe(false);
  });
  it('haptic never throws', () => {
    navigator.vibrate = () => { throw new Error('no'); };
    expect(() => haptic()).not.toThrow();
  });
});

describe('emoji', () => {
  it('personEmoji is stable and safe', () => {
    expect(personEmoji({ id: 'u1' })).toBe(personEmoji({ id: 'u1' }));
    expect(personEmoji(undefined)).toBeTruthy();
    expect(ACTIVITY_EMOJI.coffee).toBe('☕');
  });
});

describe('storage', () => {
  it('round-trips and tolerates garbage', () => {
    expect(save('k', { a: 1 })).toBe(true);
    expect(load('k')).toEqual({ a: 1 });
    localStorage.setItem('bad', '{');
    expect(load('bad', 'fb')).toBe('fb');
    remove('k');
    expect(load('k', 7)).toBe(7);
  });
  it('save returns false when quota is exceeded', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('quota'); });
    expect(save('k', 1)).toBe(false);
    spy.mockRestore();
  });
});
