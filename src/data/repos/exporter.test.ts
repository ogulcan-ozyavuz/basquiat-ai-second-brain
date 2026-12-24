import { expect, test } from 'vitest';
import { makeRepos } from './testkit';
test('export_front_matter_and_paths sanitized duplicates and skips trash', async () => {
  const f = await makeRepos();
  try {
    await f.db.execute(
      `INSERT INTO categories (id,name,color,position,created_by,created_at,updated_at) VALUES ('c','Work/Plans','violet','a0','user',0,0)`,
    );
    for (let i = 1; i <= 4; i++)
      await f.db.execute(
        `INSERT INTO notes (id,title,body_md,source,content_hash,category_id,created_at,updated_at,deleted_at) VALUES (?,?,?,'editor','x','c',0,0,?)`,
        [String(i), i === 3 ? 'A: title (2)' : 'A: title', 'Body\ntext', i === 4 ? 1 : null],
      );
    const one = await f.repos.exporter.noteMarkdown('1');
    expect(one.content).toContain('title: "A: title"');
    expect(one.content).toContain('category: "Work/Plans"');
    expect(one.content).toContain('created: "1970-01-01T00:00:00.000Z"');
    expect(one.content).toContain('people: []');
    expect(one.content).toContain('topics: []');
    expect(one.content).toContain('---\n\nBody\ntext');
    const all = await f.repos.exporter.allNotes();
    expect(all).toHaveLength(3);
    expect(new Set(all.map((n) => n.relPath)).size).toBe(3);
    expect(all[0]?.relPath).toBe('Work_Plans/1970-01-01 A_ title.md');
    expect(all[1]?.relPath).toBe('Work_Plans/1970-01-01 A_ title (2).md');
    expect(all.every((n) => n.relPath.split('/').length === 2)).toBe(true);
    await expect(f.repos.exporter.noteMarkdown('4')).rejects.toThrow();
  } finally {
    f.close();
  }
});

test.each(['..\u00a0', '\u00a0..\u00a0', '\u2003.\u2003', '\u202f..\u202f', '\ufeff..\ufeff'])(
  'export replaces dot-only category surrounded by Unicode whitespace: %j',
  async (category) => {
    const f = await makeRepos();
    try {
      await f.db.execute(
        `INSERT INTO categories (id,name,color,position,created_by,created_at,updated_at)
        VALUES ('c',?,'violet','a0','user',0,0)`,
        [category],
      );
      await f.db.execute(`INSERT INTO notes (id,title,source,content_hash,category_id,created_at,updated_at)
        VALUES ('n','Note','editor','x','c',0,0)`);
      const files = await f.repos.exporter.allNotes();
      expect(files).toHaveLength(1);
      expect(files[0]?.relPath).toBe('Untitled/1970-01-01 Note.md');
      expect(files[0]?.content).toContain(`category: ${JSON.stringify(category)}`);
    } finally {
      f.close();
    }
  },
);

test('export keeps every file name under the 255-byte macOS limit, on a character boundary', async () => {
  const f = await makeRepos();
  try {
    const title = 'Şirket içi ğüşıöç planlaması '.repeat(12); // ~360 chars, Turkish letters are 2 bytes
    for (const id of ['a', 'b'])
      await f.db.execute(
        `INSERT INTO notes (id,title,source,content_hash,created_at,updated_at) VALUES (?,?,'editor','x',0,0)`,
        [id, title],
      );
    const files = await f.repos.exporter.allNotes();
    const bytes = (s: string) => new TextEncoder().encode(s).length;
    for (const file of files) {
      const name = file.relPath.split('/').at(-1)!;
      expect(bytes(name)).toBeLessThanOrEqual(255);
      expect(name).not.toContain('\ufffd');
    }
    expect(new Set(files.map((n) => n.relPath)).size).toBe(2);
  } finally {
    f.close();
  }
});
test('exported notes point at the images copied next to them', async () => {
  const f = await makeRepos();
  try {
    const image = '![Sketch](attachments/01JFZ8K3M4N5P6Q7R8S9T0V1W2.png)';
    const note = await f.repos.notes.create({
      title: 'Board',
      bodyMd: `${image}\n\n[doc](attachments/01JFZ8K3M4N5P6Q7R8S9T0V1W3.webp)`,
      source: 'editor',
      enqueueClassify: false,
    });
    // A single note is saved wherever the user picks; its images go to `attachments/` beside it.
    expect((await f.repos.exporter.noteMarkdown(note.id)).content).toContain(image);
    // Export all writes `<Category>/<file>.md`, one folder below `attachments/`.
    const [file] = await f.repos.exporter.allNotes();
    expect(file!.relPath.split('/')).toHaveLength(2);
    expect(file!.content).toContain('![Sketch](../attachments/01JFZ8K3M4N5P6Q7R8S9T0V1W2.png)');
    expect(file!.content).toContain('[doc](attachments/01JFZ8K3M4N5P6Q7R8S9T0V1W3.webp)');
  } finally {
    f.close();
  }
});
