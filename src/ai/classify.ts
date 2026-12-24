import { stripImageSyntax } from '../data/extract';
import { cached, errorText, truncate, visible, type AiDeps } from './deps';
import { classifySchema, tool } from './schemas';
import { classifyPrompt } from './prompts/classify';
import type Anthropic from '@anthropic-ai/sdk';
export async function runClassify(noteId: string, deps: AiDeps) {
  const { repos, client } = deps;
  const note = await repos.notes.get(noteId);
  if (!visible(note)) return;
  // The note changed (or went private) mid-request: drop this result, but don't leave it "Organizing…".
  // A previously filed note keeps its filing; a never-filed one goes back to pending for the runtime.
  const abandon = async (current: typeof note | null) => {
    if (visible(current))
      await repos.notes.setAiState(noteId, { status: note.aiHash ? 'done' : 'pending', error: null });
  };
  try {
    await repos.notes.setAiState(noteId, { status: 'running', error: null });
    const context = await repos.classification.contextForAi();
    // API 2026-10-21 (SDK 1.x) rejects temperature/top_p/top_k, and Sonnet/Opus 5.5+ reject a forced
    // tool_choice; the prompt names the tool and a text reply gets one corrective retry below.
    const params: Anthropic.MessageCreateParamsNonStreaming = {
      model: deps.models.fast,
      // Current models think by default and thinking counts against max_tokens: 1200 cut the tool call
      // short on Haiku 5.5 (live check), forcing a second paid call. Room for thinking plus the filing.
      max_tokens: 4096,
      system: [cached(classifyPrompt(deps.today(), deps.timeZone)), cached(JSON.stringify(context))],
      messages: [{ role: 'user', content: truncate(note.title + '\n' + stripImageSyntax(note.bodyMd), 12000) }],
      tools: [tool('file_note', classifySchema, 'Classify the note')],
      tool_choice: { type: 'auto' },
    };
    for (let attempt = 0; attempt < 2; attempt++) {
      const beforeSend = await repos.notes.get(noteId);
      if (!visible(beforeSend) || beforeSend.contentHash !== note.contentHash) return abandon(beforeSend);
      const response = await client.create(params, { feature: 'classify' });
      const block = response.content.find((b) => b.type === 'tool_use' && b.name === 'file_note');
      const parsed = classifySchema.safeParse(block?.type === 'tool_use' ? block.input : null);
      if (!parsed.success) {
        if (attempt === 1) throw parsed.error;
        params.messages.push(
          { role: 'assistant', content: response.content },
          {
            role: 'user',
            content:
              block?.type === 'tool_use'
                ? [{ type: 'tool_result', tool_use_id: block.id, is_error: true, content: parsed.error.message }]
                : 'Return valid file_note tool input: ' + parsed.error.message,
          },
        );
        continue;
      }
      const current = await repos.notes.get(noteId);
      if (!visible(current) || current.contentHash !== note.contentHash) return abandon(current);
      const v = parsed.data;
      // Repository applies filing atomically and preserves locks; title is additionally guarded here.
      const result = await repos.classification.apply(noteId, {
        title: current.titleSource === 'user' && current.title ? current.title : v.title,
        language: v.language,
        category: {
          existingId: context.categories.some((c) => c.id === v.category.existing_id) ? v.category.existing_id : null,
          newName: v.category.new_name,
          fallbackId: context.categories.some((c) => c.id === v.category.fallback_id)
            ? v.category.fallback_id
            : undefined,
          confidence: v.category.confidence,
        },
        project: v.project
          ? {
              existingId: context.projects.some((p) => p.id === v.project?.existing_id)
                ? (v.project.existing_id ?? null)
                : null,
              newName: v.project.new_name,
              newDescription: v.project.new_description,
              confidence: v.project.confidence,
            }
          : null,
        people: v.people.map((p) => ({
          existingId: context.people.some((c) => c.id === p.existing_id) ? (p.existing_id ?? null) : null,
          name: p.name,
        })),
        topics: v.topics,
        summary: v.summary,
        keyPoints: v.key_points,
        insight: v.insight ?? null,
        actionItems: v.action_items.map((a) => ({
          title: a.title,
          assigneeName: a.assignee_name ?? null,
          dueDate: a.due_date ?? null,
        })),
        classifiedHash: note.contentHash,
      });
      if (result.projectNeedsBrief) await repos.jobs.enqueue('project_brief', result.projectNeedsBrief);
      return result;
    }
  } catch (e) {
    if (visible(await repos.notes.get(noteId)))
      await repos.notes.setAiState(noteId, { status: 'failed', error: errorText(e) });
    throw e;
  }
}
