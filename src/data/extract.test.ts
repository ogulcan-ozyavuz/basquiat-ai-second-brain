import { expect, test } from 'vitest';
import { extractMentions, extractHashtags, extractWikilinks, plainSnippet, stripImageSyntax } from './extract';
test('extracts_tokens_but_not_code_or_emails', () => {
  const md = '@ayse #ışık [[Title]] [[Title]] email@host.com `@no #no [[No]]`\n```js\n@hidden\n```';
  expect(extractMentions(md)).toEqual(['ayse']);
  expect(extractHashtags(md)).toEqual(['ışık']);
  expect(extractWikilinks(md)).toEqual(['Title', 'Title']);
  expect(plainSnippet('# Hello **world** [link](https://a.test) [[Title]]', 100)).toBe('Hello world link Title');
});
test('images read as their alt text', () => {
  const md =
    'A ![Sketch \\[v2\\]](attachments/01JFZ8K3M4N5P6Q7R8S9T0V1W2.png "t") and ![](<https://x.test/a b.png>) end';
  expect(stripImageSyntax(md)).toBe('A Sketch [v2] and  end');
  expect(plainSnippet(md, 100)).toBe('A Sketch [v2] and end');
});
