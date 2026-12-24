import { cached, visible, type AiDeps } from './deps';
import { briefPrompt, headings } from './prompts/brief';
export async function runProjectBrief(projectId: string, deps: AiDeps) {
  const overview = await deps.repos.projects.overviewForAi(projectId, { limit: 200 });
  const candidates = (
    await deps.repos.notes.getMany(
      overview.timeline.map((n) => n.noteId),
      { forAi: true },
    )
  )
    .filter(visible)
    .filter((n) => n.projectId === projectId)
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 200);
  const notes = (
    await deps.repos.notes.getMany(
      candidates.map((n) => n.id),
      { forAi: true },
    )
  )
    .filter(visible)
    .filter((n) => n.projectId === projectId);
  const response = await deps.client.create(
    {
      model: deps.models.smart,
      max_tokens: 8000, // thinking counts against max_tokens (see classify.ts)
      system: [cached(briefPrompt)],
      messages: [
        {
          role: 'user',
          content: JSON.stringify({
            name: overview.project.name,
            description: overview.project.description,
            aliases: overview.project.aliases,
            notes: notes.map((n) => ({ date: n.createdAt, title: n.title, summary: n.aiSummary })),
          }),
        },
      ],
    },
    { feature: 'project_brief' },
  );
  const text = response.content
    .filter((b) => b.type === 'text')
    .map((b) => b.text)
    .join('');
  const actual = text.match(/^#{1,6} .+$/gm) ?? [];
  if (JSON.stringify(actual) !== JSON.stringify(headings))
    throw new Error('Project brief must contain exactly four required headings');
  const current = await deps.repos.notes.getMany(
    notes.map((n) => n.id),
    { forAi: true },
  );
  if (current.length !== notes.length || current.some((n) => !visible(n) || n.projectId !== projectId)) return;
  await deps.repos.projects.setBrief(
    projectId,
    text,
    overview.noteCount,
    notes.map((n) => n.id),
  );
}
