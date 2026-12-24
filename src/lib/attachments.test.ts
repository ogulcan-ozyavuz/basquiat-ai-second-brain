import { describe, expect, it } from 'vitest';
import {
  attachmentName,
  attachmentNames,
  imageExtension,
  mentionedAttachmentNames,
  relocateAttachments,
} from './attachments';

const A = '01JFZ8K3M4N5P6Q7R8S9T0V1W2.png';
const B = '01JFZ8K3M4N5P6Q7R8S9T0V1W3.webp';

describe('image references', () => {
  it('finds stored images in note Markdown, once each, ignoring look-alikes', () => {
    const md = [
      `![Diagram \\[v2\\]](attachments/${A})`,
      `Text ![](<attachments/${B}> "Title") and again ![x](attachments/${A})`,
      '![remote](https://example.com/attachments/x.png)',
      `[a link, not an image](attachments/${B})`,
      '![bad](attachments/../etc/passwd.png)',
    ].join('\n\n');
    expect(attachmentNames(md)).toEqual([A, B]);
    expect(attachmentName(`attachments/${A}`)).toBe(A);
    expect(attachmentName(`attachments/${A}/../x.png`)).toBeNull();
    expect(attachmentName('https://example.com/a.png')).toBeNull();
  });

  it('rewrites image links for a note exported into a category folder, and still finds them', () => {
    const md = `![a](attachments/${A})\n\n![b](<attachments/${B}>)\n\n[doc](attachments/${B})`;
    const moved = relocateAttachments(md, '../');
    expect(moved).toBe(`![a](../attachments/${A})\n\n![b](<../attachments/${B}>)\n\n[doc](attachments/${B})`);
    expect(attachmentNames(moved)).toEqual([A, B]);
    expect(relocateAttachments(moved, '../')).toBe(moved);
  });

  it('counts any mention as a reference for cleanup', () => {
    expect(mentionedAttachmentNames(`see attachments/${A} or [doc](attachments/${B})`)).toEqual([A, B]);
  });
});

describe('imageExtension', () => {
  const bytes = (...values: Array<number | string>) =>
    new Uint8Array(values.flatMap((v) => (typeof v === 'string' ? [...v].map((c) => c.charCodeAt(0)) : [v])));
  it('trusts the bytes, not the label', () => {
    expect(imageExtension(bytes(0x89, 'PNG', 0x0d, 0x0a, 0x1a, 0x0a, 0))).toBe('png');
    expect(imageExtension(bytes(0xff, 0xd8, 0xff, 0xe0))).toBe('jpg');
    expect(imageExtension(bytes('GIF89a'))).toBe('gif');
    expect(imageExtension(bytes('RIFF', 0, 0, 0, 0, 'WEBPVP8 '))).toBe('webp');
    expect(imageExtension(bytes('RIFF', 0, 0, 0, 0, 'WAVEfmt '))).toBeNull();
    expect(imageExtension(bytes('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull();
  });
});
