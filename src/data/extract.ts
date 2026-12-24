import { normalizeForSearch } from '../lib/normalize';

/** Mask code without shifting offsets, so extraction and rewriting share tokens. */
function prose(md: string): string {
  const withoutFences = md.replace(
    /(^|\n) {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:\n {0,3}\2[`~]*[ \t]*(?=\n|$)|$)/g,
    (code) => code.replace(/[^\n]/g, ' '),
  );
  return withoutFences.replace(/(`+)(?!`)([\s\S]*?[^`])?\1(?!`)/g, (code) => code.replace(/[^\n]/g, ' '));
}

export function extractMentions(md: string): string[] {
  return [
    ...new Set(
      [...prose(md).matchAll(/(?:^|[^\p{L}\p{N}_@\\])@([a-zA-Z0-9._-]+)/gu)].map((m) =>
        m[1]!.replace(/[.]+$/, '').toLowerCase(),
      ),
    ),
  ];
}

export function extractHashtags(md: string): string[] {
  return [
    ...new Set(
      [...prose(md).matchAll(/(?:^|[^\p{L}\p{N}_\\])#([\p{L}\p{N}_-]+)/gu)].map((m) => m[1]!.toLocaleLowerCase('tr')),
    ),
  ];
}

export function extractWikilinks(md: string): string[] {
  return [...prose(md).matchAll(/(?<!\\)\[\[([^\]\n]+)\]\]/g)].map((m) => m[1]!.trim()).filter(Boolean);
}

/** A title that round-trips through `[[title]]`: non-blank, no `]` and no line break (see the regex above). */
export function isLinkableTitle(title: string): boolean {
  return title.trim() !== '' && !/[\]\n\r]/.test(title);
}

/** Rewrite only prose occurrences whose normalized title has the stored target. */
export function rewriteWikilinks(md: string, titles: string[], replacement: string): string {
  const keys = new Set(titles.map(normalizeForSearch));
  let result = '';
  let copiedThrough = 0;
  for (const match of prose(md).matchAll(/(?<!\\)\[\[([^\]\n]+)\]\]/g)) {
    if (!keys.has(normalizeForSearch(match[1]!))) continue;
    result += md.slice(copiedThrough, match.index) + `[[${replacement}]]`;
    copiedThrough = match.index + match[0].length;
  }
  return result + md.slice(copiedThrough);
}

/** Images as their alt text (PRODUCT F4 §9): search, snippets and AI prompts never see file names or URLs. */
export function stripImageSyntax(md: string): string {
  return md.replace(/!\[((?:[^\]\\]|\\.)*)\]\((?:<[^>\n]*>|[^)\s]*)(?:\s+"(?:[^"\\]|\\.)*")?\)/g, (_, alt: string) =>
    alt.replace(/\\(.)/g, '$1'),
  );
}

export function plainSnippet(md: string, max: number): string {
  return stripImageSyntax(md)
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^\s{0,3}(?:#{1,6}\s+|>\s*|[-*+]\s+(?:\[[ xX]\]\s*)?|\d+\.\s+)/gm, '')
    .replace(/[`*_~]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, Math.max(0, max));
}
