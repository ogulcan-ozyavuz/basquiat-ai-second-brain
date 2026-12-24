import type { IsoDate } from '../data/types';

const DAY_MS = 86_400_000;
const shortDay = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
const otherYear = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
const monthGroup = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' });
const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

/** Date-only values are local calendar dates, never UTC instants. */
function localDate(iso: IsoDate): Date {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year!, month! - 1, day!, 12);
}

export function todayIso(now: Date = new Date()): IsoDate {
  return `${String(now.getFullYear()).padStart(4, '0')}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

/** Signed local calendar-day difference; DST days need not be 24 hours long. */
export function daysSince(ms: number, now: number): number {
  const date = new Date(ms);
  const reference = new Date(now);
  return (
    (Date.UTC(reference.getFullYear(), reference.getMonth(), reference.getDate()) -
      Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())) /
    DAY_MS
  );
}

export function formatShortDate(msOrIso: number | IsoDate, now: number): string {
  const date = typeof msOrIso === 'string' ? localDate(msOrIso) : new Date(msOrIso);
  const age = daysSince(date.getTime(), now);
  if (age === 0) return 'Today';
  if (age === 1) return 'Yesterday';
  return date.getFullYear() === new Date(now).getFullYear() ? shortDay.format(date) : otherYear.format(date);
}

export function formatDayGroup(ms: number, now: number): string {
  const age = daysSince(ms, now);
  if (age === 0) return `Today · ${shortDay.format(ms).replace(',', '')}`;
  if (age > 30) return monthGroup.format(ms);
  return formatShortDate(ms, now);
}

export function formatTime(ms: number): string {
  return clock.format(ms);
}

export function formatRelative(ms: number, now: number): string {
  const minutes = Math.floor((now - ms) / 60_000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  return `${days} ${days === 1 ? 'day' : 'days'} ago`;
}

export function formatDue(iso: IsoDate, today: IsoDate): string {
  const reference = localDate(today).getTime();
  if (daysSince(localDate(iso).getTime(), reference) === -1) return 'Tomorrow';
  return formatShortDate(iso, reference);
}

export function isOverdue(iso: IsoDate, today: IsoDate): boolean {
  return iso < today;
}
