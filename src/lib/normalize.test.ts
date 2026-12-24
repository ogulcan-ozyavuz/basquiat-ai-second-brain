import { describe, expect, it } from 'vitest';
import { normalizeForSearch, slugHandle } from './normalize';

describe('normalizeForSearch', () => {
  it.each([
    ['ışık', 'isik'],
    ['IŞIK', 'isik'],
    ['İstanbul', 'istanbul'],
    ['Istanbul', 'istanbul'],
    ['Çağrı Öğüt', 'cagri ogut'],
    ['şemsiye  ve   ÜZÜM', 'semsiye ve uzum'],
    ['kâğıt', 'kagit'],
    ['INFO Meeting', 'info meeting'],
  ])('%s → %s', (input, expected) => {
    expect(normalizeForSearch(input)).toBe(expected);
  });
});

describe('slugHandle', () => {
  it.each([
    ['Ayşe Kaya', 'ayse.kaya'],
    ['Mert', 'mert'],
    ['  Elif   Şahin ', 'elif.sahin'],
    ['Jean-Luc O’Neil', 'jean-luc.oneil'],
    ['...Deniz...', 'deniz'],
  ])('%s → %s', (input, expected) => {
    expect(slugHandle(input)).toBe(expected);
  });
});
