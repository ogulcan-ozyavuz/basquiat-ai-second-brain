export function shouldReclassify(last: string | null, body: string): boolean {
  if (last === null) return true;
  if (last === body) return false;
  if (Math.abs(last.length - body.length) >= 120) return true;
  const a = last.split('\n'),
    b = body.split('\n');
  let changed = 0;
  for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) changed++;
  return changed / Math.max(a.length, b.length) >= 0.2;
}
