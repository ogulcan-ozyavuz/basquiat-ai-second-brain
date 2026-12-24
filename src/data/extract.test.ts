import { expect, test } from 'vitest';
import { extractMentions, extractHashtags, extractWikilinks, plainSnippet } from './extract';
test('extracts_tokens_but_not_code_or_emails', () => {
  const md = '@ayse #ışık [[Title]] [[Title]] email@host.com `@no #no [[No]]`\n```js\n@hidden\n```';
  expect(extractMentions(md)).toEqual(['ayse']);
  expect(extractHashtags(md)).toEqual(['ışık']);
  expect(extractWikilinks(md)).toEqual(['Title', 'Title']);
  expect(plainSnippet('# Hello **world** [link](https://a.test) [[Title]]', 100)).toBe('Hello world link Title');
});
