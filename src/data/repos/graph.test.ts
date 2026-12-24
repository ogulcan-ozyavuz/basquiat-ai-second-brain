import { expect, test } from 'vitest';
import { makeRepos } from './testkit';
test('graph_hub_and_spoke_only and graph_people_threshold_and_topics_threshold', async () => {
  const f = await makeRepos();
  try {
    await f.db.execute(
      `INSERT INTO categories (id,name,color,position,created_by,created_at,updated_at) VALUES ('c','Category','violet','a0','user',0,0)`,
    );
    await f.db.execute(
      `INSERT INTO projects (id,name,color,created_by,created_at,updated_at) VALUES ('p','Project','azure','user',0,0)`,
    );
    await f.db.execute(
      `INSERT INTO people (id,name,handle,color,is_team_member,created_by,created_at,updated_at) VALUES ('one','One','one','teal',0,'user',0,0),('two','Two','two','teal',0,'user',0,0),('team','Team','team','teal',1,'user',0,0)`,
    );
    await f.db.execute(`INSERT INTO topics (id,name) VALUES ('two','two'),('three','three')`);
    for (let i = 1; i <= 4; i++) {
      await f.db.execute(
        `INSERT INTO notes (id,title,source,content_hash,category_id,project_id,created_at,updated_at,deleted_at) VALUES (?,?,'editor','x','c','p',0,0,?)`,
        [`n${i}`, `Note ${i}`, i === 4 ? 10 : null],
      );
      await f.db.execute(`INSERT INTO note_topics VALUES (?,'three','user')`, [`n${i}`]);
      if (i <= 2) {
        await f.db.execute(`INSERT INTO note_topics VALUES (?,'two','user')`, [`n${i}`]);
        await f.db.execute(`INSERT INTO note_people VALUES (?,'two','mention')`, [`n${i}`]);
      }
    }
    await f.db.execute(`INSERT INTO note_people VALUES ('n1','one','mention'),('n4','one','mention')`);
    await f.db.execute(
      `INSERT INTO note_links (id,src_id,dst_id,kind,status,created_at) VALUES ('l','n1','n2','manual','active',0),('r','n2','n3','ai','rejected',0),('trash','n1','n4','wikilink','active',0)`,
    );
    const g = await f.repos.graph.build();
    expect(g.nodes.map((n) => n.id).sort()).toEqual(
      ['category:c', 'note:n1', 'note:n2', 'note:n3', 'person:team', 'person:two', 'project:p', 'topic:three'].sort(),
    );
    expect(g.edges.filter((e) => e.source.startsWith('note:') && e.target.startsWith('note:'))).toEqual([
      { source: 'note:n1', target: 'note:n2', kind: 'manual' },
    ]);
    expect(g.nodes.find((n) => n.id === 'project:p')?.weight).toBe(3);
    expect(g.edges.filter((e) => e.kind === 'project')).toHaveLength(3);
    expect(g.nodes.find((n) => n.id === 'note:n1')).toMatchObject({ color: 'violet', categoryId: 'c', weight: 1 });
  } finally {
    f.close();
  }
});
