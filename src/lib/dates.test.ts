import { describe, expect, it } from 'vitest';
import {
  daysSince,
  formatDayGroup,
  formatDue,
  formatRelative,
  formatShortDate,
  formatTime,
  isOverdue,
  todayIso,
} from './dates';

const local = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min).getTime();
const now = local(2026, 12, 24);

describe('date display', () => {
  it('formats supplied local dates, not UTC dates', () => {
    expect(todayIso(new Date(2026, 11, 24, 0, 1))).toBe('2026-12-24');
    expect(formatTime(local(2026, 12, 24, 10, 42))).toBe('10:42');
    expect(formatTime(local(2026, 12, 24, 0, 2))).toBe('00:02');
  });
  it.each([
    [local(2025, 12, 24), local(2025, 12, 24), 'Today · Wed Dec 24'],
    [local(2026, 12, 23), now, 'Yesterday'],
    [local(2025, 12, 22), local(2025, 12, 24), 'Mon, Dec 22'],
    [local(2026, 12, 1), local(2027, 1, 2), 'December 2026'],
    [local(2026, 11, 24), now, 'Tue, Nov 24'],
  ])('groups %s relative to %s', (ms, reference, want) => expect(formatDayGroup(ms, reference)).toBe(want));
  it.each([
    ['2026-12-24', 'Today'],
    ['2026-12-23', 'Yesterday'],
    ['2026-12-22', 'Tue, Dec 22'],
    ['2025-12-22', 'Dec 22, 2025'],
    ['2027-01-02', 'Jan 2, 2027'],
  ])('formats short date %s', (iso, want) => expect(formatShortDate(iso, now)).toBe(want));
  it('formats a timestamp and date-only input identically', () =>
    expect(formatShortDate(local(2026, 12, 22), now)).toBe('Tue, Dec 22'));
  it.each([
    ['2026-12-24', 'Today'],
    ['2026-12-25', 'Tomorrow'],
    ['2026-12-26', 'Sat, Dec 26'],
    ['2026-12-22', 'Tue, Dec 22'],
    ['2025-12-22', 'Dec 22, 2025'],
  ])('formats due %s', (iso, want) => expect(formatDue(iso, '2026-12-24')).toBe(want));
  it.each([
    ['2026-12-23', true],
    ['2026-12-24', false],
    ['2026-12-25', false],
  ])('checks overdue %s', (iso, want) => expect(isOverdue(iso, '2026-12-24')).toBe(want));
  it.each([
    [0, 'Just now'],
    [59_000, 'Just now'],
    [60_000, '1 min ago'],
    [180_000, '3 min ago'],
    [3_600_000, '1 hr ago'],
    [7_200_000, '2 hr ago'],
    [86_400_000, '1 day ago'],
    [172_800_000, '2 days ago'],
    [-60_000, 'Just now'],
  ])('formats relative elapsed %s', (age, want) => expect(formatRelative(now - age, now)).toBe(want));
  it('counts calendar boundaries rather than 24-hour periods', () => {
    expect(daysSince(local(2026, 12, 23, 23, 59), local(2026, 12, 24, 0, 1))).toBe(1);
    expect(daysSince(local(2026, 12, 24, 0, 1), local(2026, 12, 24, 23, 59))).toBe(0);
    expect(daysSince(local(2026, 3, 7), local(2026, 3, 9))).toBe(2);
    expect(daysSince(local(2026, 12, 25), now)).toBe(-1);
  });
});
