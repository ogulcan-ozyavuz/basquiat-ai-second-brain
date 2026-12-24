// Text normalization for search and matching (PRODUCT.md §10.10).

/** Turkish-aware fold: İ/I/ı → i, lowercase, strip diacritics (ş→s, ğ→g, ç→c, ö→o, ü→u, â→a), collapse whitespace. */
export function normalizeForSearch(text: string): string {
  return text
    .toLocaleLowerCase('tr')
    .replace(/ı/g, 'i')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Person handle slug: "Ayşe Kaya" → "ayse.kaya". Only [a-z0-9._-]; never starts or ends with a dot. */
export function slugHandle(name: string): string {
  return normalizeForSearch(name)
    .replace(/ /g, '.')
    .replace(/[^a-z0-9._-]/g, '')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+|\.+$/g, '');
}
