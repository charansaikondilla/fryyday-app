import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  at, dayKey, daysFromToday, daysUntil, isWeekend, hhmm, formatTime, formatDay, formatWhen,
  formatDateLong, timeAgo, nextDays, timeSlots, weekdayName, DAY,
} from '../src/lib/dates';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 11, 11, 15, 30)); // Fri 11 Dec 2026, local
});
afterEach(() => vi.useRealTimers());

describe('dates', () => {
  it('at/hhmm/dayKey round-trip', () => {
    expect(hhmm(at(0, '09:05'))).toBe('09:05');
    expect(dayKey(at(1))).toBe('2026-12-12');
    expect(daysFromToday(at(3, '23:59'))).toBe(3);
    expect(daysFromToday(at(-1, '00:00'))).toBe(-1);
  });
  it('formatTime handles midnight and noon', () => {
    expect(formatTime(at(0, '00:00'))).toBe('12:00 AM');
    expect(formatTime(at(0, '12:00'))).toBe('12:00 PM');
    expect(formatTime(at(0, '13:07'))).toBe('1:07 PM');
  });
  it('formatDay labels', () => {
    expect(formatDay(at(0))).toBe('Today');
    expect(formatDay(at(1))).toBe('Tomorrow');
    expect(formatDay(at(-1))).toBe('Yesterday');
    expect(formatDay(at(3))).toBe('Mon');
    expect(formatDay(at(3), { long: true })).toBe('Monday');
    expect(formatDay(at(10))).toBe('Mon, 21 Dec');
    expect(formatWhen(at(1, '18:00'))).toBe('Tomorrow, 6:00 PM');
    expect(formatDateLong(at(0))).toBe('Fri, Dec 11, 2026');
  });
  it('weekday helpers', () => {
    expect(weekdayName(at(0))).toBe('Fri');
    expect(daysUntil(5)).toBe(0);
    expect(daysUntil(1)).toBe(3);
    expect(isWeekend(at(1))).toBe(true);
    expect(isWeekend(at(0))).toBe(false);
  });
  it('timeAgo', () => {
    const now = Date.now();
    expect(timeAgo(now - 10_000)).toBe('Just now');
    expect(timeAgo(now - 5 * 60_000)).toBe('5 min ago');
    expect(timeAgo(now - 2 * 3600_000)).toBe('2 hrs ago');
    expect(timeAgo(now + 5000)).toBe('Just now'); // future clamps
    expect(timeAgo(at(-1, '10:00'))).toBe('Yesterday');
    expect(timeAgo(at(-3, '10:00'))).toBe('3 days ago');
    expect(timeAgo(at(-20, '10:00'))).toMatch(/^\d+ [A-Z][a-z]{2}$/);
  });
  it('nextDays / timeSlots', () => {
    const d = nextDays(7);
    expect(d).toHaveLength(7);
    expect(d[0].label).toBe('Today');
    expect(d[1].label).toBe('Tomorrow');
    const s = timeSlots(6, 23);
    expect(s[0].value).toBe('06:00');
    expect(s.at(-1).value).toBe('23:00');
    expect(s).toHaveLength(35);
  });
  it('DST-safe day diff', () => expect(DAY).toBe(86_400_000));
});
