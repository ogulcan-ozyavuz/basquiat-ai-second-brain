import { generateNKeysBetween } from 'fractional-indexing';
import { newId } from '../lib/ids';
import { noteContentHash } from '../lib/hash';
import type { Db, Statement } from '../data/db';
import type { Millis } from '../data/types';
import { DEFAULT_CATEGORIES } from '../data/repos/categories';
import { ftsStatements } from '../data/repos/notes';

/** Reproducible content and relationships; fresh ULIDs prevent collisions with user data. */
export async function seedDemoData(db: Db, opts: { scale?: number; now?: Millis } = {}): Promise<void> {
  if ((await db.select('SELECT id FROM notes LIMIT 1')).length) return;
  const now = opts.now ?? Date.UTC(2026, 11, 24, 12);
  const day = 86_400_000;
  let state = 0x1234abcd;
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  const statements: Statement[] = [];
  const categories = DEFAULT_CATEGORIES.map(([name, color, description], i) => {
    const id = newId();
    statements.push({
      sql: "INSERT INTO categories (id,name,color,description,position,created_by,created_at,updated_at) VALUES (?,?,?,?,?,'system',?,?)",
      params: [id, name, color, description, `a${i}`, now, now],
    });
    return id;
  });
  const projects = ['Nuvio', 'Atlas Migration', 'Hiring Q1'].map((name, i) => {
    const id = newId();
    statements.push({
      sql: "INSERT INTO projects (id,name,aliases,description,color,created_by,created_at,updated_at) VALUES (?,?,?,?,?,'user',?,?)",
      params: [
        id,
        name,
        JSON.stringify(i === 0 ? ['Nuvio App'] : []),
        ['Product strategy and pricing', 'Platform migration plan', 'Growing our team'][i]!,
        ['violet', 'emerald', 'fuchsia'][i]!,
        now,
        now,
      ],
    });
    return id;
  });
  const people = [
    ['Ayşe Kaya', 'ayse', 'Product designer'],
    ['Mert Can', 'mert', 'Engineer'],
    ['Deniz Yılmaz', 'deniz', 'Engineering lead'],
    ['Elif Şahin', 'elif', 'Product manager'],
  ].map(([name, handle, role], i) => {
    const id = newId();
    statements.push({
      sql: "INSERT INTO people (id,name,handle,role,color,is_team_member,created_by,created_at,updated_at) VALUES (?,?,?,?,?,1,'user',?,?)",
      params: [id, name!, handle!, role!, ['violet', 'emerald', 'tangerine', 'fuchsia'][i]!, now, now],
    });
    return { id, name: name!, handle: handle! };
  });
  const topics = ['pricing', 'planning', 'design', 'migration', 'hiring', 'learning'].map((name) => {
    const id = newId();
    statements.push({ sql: 'INSERT INTO topics (id,name) VALUES (?,?)', params: [id, name] });
    return { id, name };
  });
  const ids = Array.from({ length: 300 + Math.max(0, Math.floor(opts.scale ?? 0)) }, () => newId());
  for (let i = 0; i < ids.length; i++) {
    const id = ids[i]!;
    const person = people[i % people.length]!;
    const projectId = projects[i % projects.length]!;
    const age = i === 0 ? 2 : Math.floor(random() * 120);
    const created = now - age * day - Math.floor(random() * 86_400_000);
    const tr = i % 2 === 1;
    const synthetic = i >= 300;
    const title =
      i === 0
        ? 'Nuvio pricing sync'
        : synthetic
          ? `Synthetic note ${i - 299}`
          : tr
            ? `${['Nuvio tasarım', 'Atlas geçiş', 'İşe alım', 'Haftalık değerlendirme', 'Öğrenme günlüğü'][i % 5]} ${i}`
            : `${['Product review', 'Migration planning', 'Hiring discussion', 'Weekly reflection', 'Learning journal'][i % 5]} ${i}`;
    // Only some Nuvio notes reference the pricing decision, so the graph shows clusters instead of one starburst.
    const citesPricing = i > 0 && !synthetic && i % 12 === 0;
    const body =
      i === 0
        ? 'We decided to launch Nuvio Pro at $19 per month, with a 14-day free trial. @ayse will update the pricing page and @mert will implement billing. #pricing #planning'
        : tr
          ? `## ${title}\n\n@${person.handle} ile İstanbul ekibinin ışık hızındaki ilerlemesini konuştuk. Öncelik müşteri deneyimi ve sürdürülebilir planlama.${citesPricing ? ' [[Nuvio pricing sync]] kararını referans alıyoruz.' : ''}\n\n- Tasarım geri bildirimlerini topla\n- [ ] Sonraki adımı paylaş\n\n#planning #${topics[i % topics.length]!.name}`
          : `## ${title}\n\nDiscussed progress with @${person.handle}. We agreed to focus on customer experience and a sustainable delivery plan.${citesPricing ? ' See [[Nuvio pricing sync]] for the decision.' : ''}\n\n- Review customer feedback\n- [ ] Share the next milestone\n\n#planning #${topics[i % topics.length]!.name}`;
    const summary =
      i === 0
        ? 'Nuvio Pro will cost $19/month with a 14-day trial.'
        : tr
          ? 'Müşteri deneyimi ve sonraki adımlar üzerinde anlaştık.'
          : 'Agreed on customer experience priorities and next steps.';
    const hash = await noteContentHash(title, body);
    statements.push({
      sql: "INSERT INTO notes (id,title,title_source,body_md,source,category_id,category_source,ai_category_id,project_id,project_source,ai_project_id,pinned,content_hash,ai_status,ai_hash,ai_summary,ai_key_points,ai_insight,ai_language,ai_updated_at,created_at,updated_at) VALUES (?,?,'ai',?,'capture',?,'ai',?,?,'ai',?,?,?,?,?,?,?,?,?,?,?,?)",
      params: [
        id,
        title,
        body,
        categories[i % categories.length]!,
        categories[i % categories.length]!,
        projectId,
        projectId,
        i === 0 ? 1 : 0,
        hash,
        'done',
        hash,
        summary,
        JSON.stringify(['Customer experience', 'Next milestone']),
        i === 0 ? 'The trial reduces adoption friction.' : null,
        tr ? 'tr' : 'en',
        created,
        created,
        created,
      ],
    });
    statements.push({
      sql: "INSERT INTO note_people (note_id,person_id,source) VALUES (?,?,'mention')",
      params: [id, person.id],
    });
    const noteTopics = [...new Set([topics[1]!, topics[i % topics.length]!])];
    for (const topic of noteTopics)
      statements.push({
        sql: "INSERT INTO note_topics (note_id,topic_id,source) VALUES (?,?,'user')",
        params: [id, topic.id],
      });
    if (i === 0)
      statements.push({
        sql: "INSERT INTO note_people (note_id,person_id,source) VALUES (?,?,'mention')",
        params: [id, people[1]!.id],
      });
    statements.push(
      ...ftsStatements(
        id,
        title,
        body,
        noteTopics.map((t) => t.name),
        [`${person.name} ${person.handle}`, ...(i === 0 ? [`${people[1]!.name} ${people[1]!.handle}`] : [])],
      ).slice(1),
    );
  }
  for (let i = 12; i < Math.min(ids.length, 300); i += 12)
    statements.push({
      sql: "INSERT INTO note_links (id,src_id,dst_id,dst_title,kind,created_at) VALUES (?,?,?,'Nuvio pricing sync','wikilink',?)",
      params: [newId(), ids[i]!, ids[0]!, now],
    });
  const taskPositions = generateNKeysBetween(null, null, 40);
  for (let i = 0; i < 40; i++) {
    const id = newId(),
      status = ['todo', 'in_progress', 'blocked', 'done'][i % 4]!;
    const created = now - (5 + (i % 15)) * day;
    const due = new Date(now + ((i % 7) - 4) * day).toISOString().slice(0, 10);
    statements.push({
      sql: 'INSERT INTO tasks (id,title,body_md,status,position,assignee_id,project_id,source_note_id,due_date,priority,created_via,created_at,updated_at,last_activity_at,completed_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      params: [
        id,
        `${['Review pricing page', 'Migrate customer data', 'Schedule candidate interview', 'Share design feedback'][i % 4]} ${i + 1}`,
        'Follow up on the agreed next step.',
        status,
        taskPositions[i]!,
        i % 2 === 0 ? null : people[Math.floor(i / 2) % 4]!.id,
        projects[i % 3]!,
        ids[i]!,
        due,
        ['normal', 'high', 'urgent', 'low'][i % 4]!,
        'board',
        created,
        created,
        i % 3 === 0 ? created : now,
        status === 'done' ? now - day : null,
      ],
    });
    statements.push({
      sql: "INSERT INTO task_updates (id,task_id,kind,body,created_at) VALUES (?,?,'created',?,?)",
      params: [newId(), id, JSON.stringify({ title: `Seed task ${i + 1}` }), created],
    });
  }
  await db.batch(statements);
}
