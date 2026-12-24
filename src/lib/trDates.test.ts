import { describe, expect, it } from 'vitest';
import { parseTrDate } from './trDates';

describe('parseTrDate', () => {
  it.each([
    ['bugün', '2026-12-24'],
    ['yarın', '2026-12-25'],
    ['öbür gün', '2026-12-26'],
    ['pazartesi', '2026-12-28'],
    ['salı', '2026-12-29'],
    ['çarşamba', '2026-12-30'],
    ['perşembe', '2026-12-31'],
    ['cuma', '2026-12-25'],
    ['cumartesi', '2026-12-26'],
    ['pazar', '2026-12-27'],
    ['pzt', '2026-12-28'],
    ['sal', '2026-12-29'],
    ['çar', '2026-12-30'],
    ['per', '2026-12-31'],
    ['cum', '2026-12-25'],
    ['cmt', '2026-12-26'],
    ['paz', '2026-12-27'],
    ['haftaya', '2026-12-28'],
    ['gelecek hafta', '2026-12-28'],
    ['ay sonu', '2026-12-31'],
    ['28.12', '2026-12-28'],
    ['28/12', '2026-12-28'],
    ['28.12.2026', '2026-12-28'],
    ['05.01', '2027-01-05'],
    ['BUGÜN', '2026-12-24'],
    ['YARIN', '2026-12-25'],
    ['obur gun', '2026-12-26'],
  ])('parses %s with exact original offsets', (text, date) => {
    expect(parseTrDate(`📝 iş ${text} bitir`, '2026-12-24')).toEqual({ date, start: 6, end: 6 + text.length });
  });
  it.each([
    ['cuma', '2026-12-25', '2027-01-01'],
    ['haftaya', '2026-12-28', '2027-01-04'],
    ['28.12', '2026-01-02', '2026-12-28'],
    ['28.12', '2026-12-28', '2026-12-28'],
    ['28.12', '2026-12-29', '2027-12-28'],
    ['yarın', '2026-12-31', '2027-01-01'],
    ['ay sonu', '2028-02-01', '2028-02-29'],
    ['ay sonu', '2027-02-28', '2027-02-28'],
    ['29.02', '2026-12-24', '2028-02-29'],
    ['28.12.2025', '2026-12-24', '2025-12-28'],
    ['öbür   gün', '2026-12-31', '2027-01-02'],
  ])('%s from %s resolves calendar boundaries', (text, today, date) => {
    expect(parseTrDate(text, today)?.date).toBe(date);
  });
  it.each([
    '31.02',
    '29.02.2026',
    '00.12',
    '12.13',
    '128.12',
    '28.12.26',
    '28/12.2026',
    'yarınki',
    'pazarlama',
    '@cum',
    '#yarın',
    'nothing',
  ])('does not parse %s', (text) => {
    expect(parseTrDate(text, '2026-12-24')).toBeNull();
  });
  it('returns the first valid expression, not the longest or last', () => {
    expect(parseTrDate('31.02 sonra yarın cuma', '2026-12-24')).toEqual({ date: '2026-12-25', start: 12, end: 17 });
  });
});
