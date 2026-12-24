import { expect, test } from 'vitest';
import { makeRepos } from './testkit';
test('chat_threads_by_exact_scope and message persistence', async () => {
  let now = 100;
  const f = await makeRepos({ now: () => now });
  try {
    const a = await f.repos.chat.createThread({ kind: 'all' }, 'All');
    const n = await f.repos.chat.createThread({ kind: 'note', id: 'same' }, 'Note');
    await f.repos.chat.createThread({ kind: 'project', id: 'same' }, 'Project');
    await f.repos.chat.createThread({ kind: 'note', id: 'different' }, 'Other');
    expect(await f.repos.chat.threads({ kind: 'all' })).toEqual([a]);
    expect(await f.repos.chat.threads({ kind: 'note', id: 'same' })).toEqual([n]);
    now = 200;
    const message = await f.repos.chat.addMessage(n.id, {
      role: 'assistant',
      contentMd: 'Answer',
      citations: [{ kind: 'note', id: 'same' }],
      toolTrace: [{ tool: 'search', summary: 'Found' }],
    });
    expect(await f.repos.chat.messages(n.id)).toEqual([message]);
    expect((await f.repos.chat.threads({ kind: 'note', id: 'same' }))[0]?.updatedAt).toBe(200);
    await f.repos.chat.renameThread(n.id, 'Renamed');
    expect((await f.repos.chat.threads({ kind: 'note', id: 'same' }))[0]?.title).toBe('Renamed');
    expect(f.emitted.at(-2)?.tables).toEqual(expect.arrayContaining(['chat_messages', 'chat_threads']));
  } finally {
    f.close();
  }
});
