import type { IsoDate } from '../data/types';
import { normalizeForSearch } from './normalize';

const weekdays: Record<string, number> = {
  pazartesi: 1,
  pzt: 1,
  sali: 2,
  sal: 2,
  carsamba: 3,
  car: 3,
  persembe: 4,
  per: 4,
  cuma: 5,
  cum: 5,
  cumartesi: 6,
  cmt: 6,
  pazar: 0,
  paz: 0,
};
const phrases = ['obur gun', 'gelecek hafta', 'ay sonu', 'bugun', 'yarin', 'haftaya', ...Object.keys(weekdays)];
const letterVariants: Record<string, string> = { i: '[iıİI]', s: '[sş]', g: '[gğ]', c: '[cç]', o: '[oö]', u: '[uü]' };
const words = phrases
  .sort((a, b) => b.length - a.length)
  .map((phrase) => [...phrase].map((char) => (char === ' ' ? '\\s+' : (letterVariants[char] ?? char))).join(''))
  .join('|');
// Match the whole numeric expression even if invalid, rather than accepting its valid prefix.
const expression = new RegExp(
  `(?<![\\p{L}\\p{M}\\p{N}_@#!./])(?:\\d+(?:[./]\\d+)+|${words})(?![\\p{L}\\p{M}\\p{N}_])`,
  'giu',
);

/** First valid Turkish/day-first expression; offsets are UTF-16 indices in the original input. */
export function parseTrDate(text: string, today: IsoDate): { date: IsoDate; start: number; end: number } | null {
  const reference = new Date(`${today}T12:00:00Z`);
  for (const match of text.matchAll(expression)) {
    const value = normalizeForSearch(match[0]);
    const date = new Date(reference);
    if (/^\d/.test(value)) {
      const numeric = /^(\d{1,2})([./])(\d{1,2})(?:\2(\d{4}))?$/.exec(value);
      if (!numeric) continue;
      const day = Number(numeric[1]);
      const month = Number(numeric[3]);
      const explicitYear = numeric[4] !== undefined;
      let year = explicitYear ? Number(numeric[4]) : reference.getUTCFullYear();
      if (day < 1 || day > 31 || month < 1 || month > 12 || year < 1) continue;
      let found = false;
      // The next leap day can be up to eight years away across a non-leap century.
      const lastYear = explicitYear ? year : year + 8;
      for (; year <= lastYear; year++) {
        date.setUTCFullYear(year, month - 1, day);
        if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) continue;
        if (!explicitYear && date < reference) continue;
        found = true;
        break;
      }
      if (!found) continue;
    } else if (value === 'ay sonu') {
      date.setUTCMonth(date.getUTCMonth() + 1, 0);
    } else {
      let offset: number;
      if (value === 'bugun') offset = 0;
      else if (value === 'yarin') offset = 1;
      else if (value === 'obur gun') offset = 2;
      else {
        const weekday = value === 'haftaya' || value === 'gelecek hafta' ? 1 : weekdays[value]!;
        offset = (weekday - date.getUTCDay() + 7) % 7 || 7;
      }
      date.setUTCDate(date.getUTCDate() + offset);
    }
    return { date: date.toISOString().slice(0, 10), start: match.index, end: match.index + match[0].length };
  }
  return null;
}
