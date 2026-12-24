import type Anthropic from '@anthropic-ai/sdk';
import { cached, visible, type AiDeps } from './deps';
import { linkSchema, tool } from './schemas';
import { linkPrompt } from './prompts/link';
export async function runLink(noteId: string, deps: AiDeps) {
  const { repos } = deps;
  let note = await repos.notes.get(noteId);
  if (!visible(note)) return;
  const candidates = await repos.links.candidatesForAi(noteId, 30);
  const allowed = new Set(
    (
      await repos.notes.getMany(
        candidates.map((c) => c.id),
        { forAi: true },
      )
    )
      .filter(visible)
      .map((n) => n.id),
  );
  const latest = await repos.notes.getMany([...allowed], { forAi: true });
  const currentCandidates = new Set(latest.filter(visible).map((candidate) => candidate.id));
  note = await repos.notes.get(noteId);
  if (!visible(note)) return;
  const safe = candidates.filter((c) => currentCandidates.has(c.id) && c.id !== noteId);
  // API 2026-10-21 rejects temperature; Sonnet/Opus 5.5+ reject a forced tool_choice (the prompt names the tool).
  const params: Anthropic.MessageCreateParamsNonStreaming = {
    model: deps.models.fast,
    max_tokens: 4096, // thinking counts against max_tokens (see classify.ts)
    system: [cached(linkPrompt)],
    messages: [
      {
        role: 'user',
        content: JSON.stringify({
          subject: {
            title: note.title,
            summary: note.aiSummary,
            topics: note.topics.map((t) => t.name),
            project: note.projectId,
            people: note.people.map((p) => p.name),
          },
          candidates: safe.map((c) => ({ ...c, summary: c.summary.slice(0, 300) })),
        }),
      },
    ],
    tools: [tool('relate_notes', linkSchema, 'Find relevant notes')],
    tool_choice: { type: 'auto' },
  };
  // With tool_choice auto a reply can be text or a malformed call: one corrective turn, like classify.
  let data: ReturnType<typeof linkSchema.parse> | undefined;
  for (let attempt = 0; attempt < 2 && !data; attempt++) {
    const result = await deps.client.create(params, { feature: 'link' });
    const block = result.content.find((b) => b.type === 'tool_use' && b.name === 'relate_notes');
    const parsed = linkSchema.safeParse(block?.type === 'tool_use' ? block.input : null);
    if (parsed.success) data = parsed.data;
    else if (attempt === 1) throw parsed.error;
    else
      params.messages.push(
        { role: 'assistant', content: result.content },
        {
          role: 'user',
          content:
            block?.type === 'tool_use'
              ? [{ type: 'tool_result', tool_use_id: block.id, is_error: true, content: parsed.error.message }]
              : 'Return valid relate_notes tool input: ' + parsed.error.message,
        },
      );
  }
  if (!data) return;
  if (!visible(await repos.notes.get(noteId))) return;
  const stillAllowed = new Set(
    (
      await repos.notes.getMany(
        safe.map((c) => c.id),
        { forAi: true },
      )
    )
      .filter(visible)
      .map((n) => n.id),
  );
  const seen = new Set<string>();
  await repos.links.replaceAi(
    noteId,
    data.related
      .filter(
        (r) => r.strength >= 0.5 && stillAllowed.has(r.note_id) && !seen.has(r.note_id) && (seen.add(r.note_id), true),
      )
      .map((r) => ({ noteId: r.note_id, strength: r.strength, reason: r.reason.split(/\s+/).slice(0, 12).join(' ') })),
  );
}
