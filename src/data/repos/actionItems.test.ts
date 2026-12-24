import { expect, test } from 'vitest';
import { makeRepos } from './testkit';
test('action_item_convert_creates_task_with_source_note atomically and once', async () => {
  const f = await makeRepos({ now: () => 100 });
  try {
    await f.db.execute(
      `INSERT INTO projects (id,name,color,created_by,created_at,updated_at) VALUES ('p','Project','violet','user',0,0)`,
    );
    await f.db.execute(
      `INSERT INTO notes (id,source,content_hash,project_id,created_at,updated_at) VALUES ('n','editor','x','p',0,0)`,
    );
    await f.db.execute(
      `INSERT INTO action_items (id,note_id,title,due_date,created_at) VALUES ('a','n','Follow up','2026-12-24',0),('b','n','Dismiss',NULL,0)`,
    );
    const task = await f.repos.actionItems.convert('a');
    expect(task).toMatchObject({
      sourceNoteId: 'n',
      projectId: 'p',
      createdVia: 'note',
      title: 'Follow up',
      dueDate: '2026-12-24',
    });
    expect((await f.repos.actionItems.listForNote('n'))[0]).toMatchObject({ state: 'converted', taskId: task.id });
    expect(f.emitted).toHaveLength(1);
    expect(f.emitted[0]?.tables).toEqual(expect.arrayContaining(['tasks', 'task_updates', 'action_items']));
    await expect(f.repos.actionItems.convert('a')).rejects.toThrow();
    expect(await f.repos.tasks.board({ scope: 'mine' })).toHaveLength(1);
    await f.repos.actionItems.dismiss('b');
    expect((await f.repos.actionItems.listForNote('n'))[1]?.state).toBe('dismissed');
  } finally {
    f.close();
  }
});
