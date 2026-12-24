import { relocateAttachments } from '../../lib/attachments';
import type { ExportRepo, RepoContext } from './types';

interface ExportRow {
  id: string;
  title: string;
  body: string;
  created: number;
  updated: number;
  category: string | null;
  project: string | null;
  people: string;
  topics: string;
}
const select = `SELECT n.id, n.title, n.body_md AS body, n.created_at AS created, n.updated_at AS updated,
  c.name AS category, p.name AS project,
  (SELECT json_group_array(name) FROM (SELECT pe.name FROM people pe JOIN note_people np ON np.person_id = pe.id WHERE np.note_id = n.id ORDER BY pe.name, pe.id)) AS people,
  (SELECT json_group_array(name) FROM (SELECT t.name FROM topics t JOIN note_topics nt ON nt.topic_id = t.id WHERE nt.note_id = n.id ORDER BY t.name, t.id)) AS topics
  FROM notes n LEFT JOIN categories c ON c.id = n.category_id LEFT JOIN projects p ON p.id = n.project_id
  WHERE n.deleted_at IS NULL`;

/** macOS allows 255 bytes per path component; leave room for the date prefix, " (n)" and ".md". */
const MAX_NAME_BYTES = 200;
const utf8 = new TextEncoder();

function safeName(name: string) {
  // Keep each name a single portable path component; never allow "." or "..".
  let component = name
    .normalize('NFC')
    .replace(/[<>:"/\\|?*\u0000-\u001f\u007f]/g, '_')
    .trim();
  if (utf8.encode(component).length > MAX_NAME_BYTES) {
    let bytes = 0,
      cut = '';
    for (const char of component) {
      bytes += utf8.encode(char).length;
      if (bytes > MAX_NAME_BYTES) break;
      cut += char;
    }
    component = cut;
  }
  component = component.replace(/[. ]+$/g, '');
  return !component || component === '.' || component === '..' ? 'Untitled' : component;
}

function exportedNote(row: ExportRow) {
  const created = new Date(row.created).toISOString();
  const fields = {
    title: row.title,
    created,
    updated: new Date(row.updated).toISOString(),
    category: row.category,
    project: row.project,
    people: JSON.parse(row.people) as string[],
    topics: JSON.parse(row.topics) as string[],
  };
  const content = `---\n${Object.entries(fields)
    .map(([key, value]) => `${key}: ${JSON.stringify(value)}`)
    .join('\n')}\n---\n\n${row.body}`;
  return { fileName: `${created.slice(0, 10)} ${safeName(row.title)}.md`, content };
}

export function createExportRepo(ctx: RepoContext): ExportRepo {
  return {
    async noteMarkdown(noteId) {
      const [row] = await ctx.db.select<ExportRow>(`${select} AND n.id = ?`, [noteId]);
      if (!row) throw new Error('Note not found');
      return exportedNote(row);
    },
    async allNotes() {
      const rows = await ctx.db.select<ExportRow>(`${select} ORDER BY n.created_at, n.id`);
      const used = new Set<string>();
      return rows.map((row) => {
        const note = exportedNote(row);
        const base = `${safeName(row.category ?? 'Uncategorized')}/${note.fileName.slice(0, -3)}`;
        let relPath = `${base}.md`;
        let suffix = 2;
        // macOS's default filesystem is case-insensitive; reserve the final path, not just the title.
        while (used.has(relPath.toLocaleLowerCase('en-US'))) relPath = `${base} (${suffix++}).md`;
        used.add(relPath.toLocaleLowerCase('en-US'));
        // Notes sit one folder below the export root; their images are copied to `<root>/attachments/`.
        return { relPath, content: relocateAttachments(note.content, '../') };
      });
    },
  };
}
