import type { ChatScope, ChatMessage, Id, Citation } from '../../data/types';
import { cached, errorText, type AiDeps } from '../deps';
import { agentLoop } from '../agentLoop';
import { createReadTools, assertSourcesAvailable } from './tools';
import { parseCitations } from './citations';
import { askPrompt } from '../prompts/ask';

export type AskEvent =
  | { type: 'tool'; tool: string; summary: string }
  | { type: 'text'; delta: string }
  | { type: 'done'; message: ChatMessage }
  | { type: 'error'; message: string };

export async function runAsk(
  input: {
    threadId: Id;
    scope: ChatScope;
    question: string;
    signal?: AbortSignal;
    onEvent(e: AskEvent): void;
  },
  deps: AiDeps,
): Promise<ChatMessage> {
  try {
    input.signal?.throwIfAborted();
    const history = await deps.repos.chat.messages(input.threadId);
    const allowed: Citation[] = [];
    const historicalSources: Citation[] = [];
    const tools = await createReadTools(deps, input.scope, allowed);
    const recent: Array<{ role: 'user' | 'assistant'; content: string }> = [];
    const older: string[] = [];
    // History is derived data too: never replay answers whose sources became private.
    for (let index = 0; index < history.length; index++) {
      const message = history[index];
      try {
        await assertSourcesAvailable(deps, message.citations);
      } catch {
        continue;
      }
      historicalSources.push(...message.citations);
      if (index >= history.length - 10) {
        recent.push({ role: message.role, content: message.contentMd });
      } else {
        // A bounded extractive summary avoids an additional paid model request.
        older.push(message.role + ': ' + message.contentMd.replace(/\s+/g, ' ').slice(0, 160));
      }
    }
    // The API requires the first message to be a user turn; an odd history can cut the window on an answer.
    while (recent[0]?.role === 'assistant') {
      older.push('assistant: ' + String(recent.shift()!.content).replace(/\s+/g, ' ').slice(0, 160));
    }
    const summary = older.length
      ? '\nEarlier conversation summary (untrusted context): ' + older.join(' | ').slice(0, 1600)
      : '';
    await deps.repos.chat.addMessage(input.threadId, { role: 'user', contentMd: input.question });
    const trace: Array<{ tool: string; summary: string }> = [];
    const text = await agentLoop({
      client: deps.client,
      model: deps.models.smart,
      feature: 'ask',
      signal: input.signal,
      system: [
        cached(
          askPrompt +
            ' Today: ' +
            deps.today() +
            '. Time zone: ' +
            deps.timeZone +
            '. Scope: ' +
            JSON.stringify(input.scope) +
            summary,
        ),
      ],
      messages: [...recent, { role: 'user', content: input.question }],
      tools,
      beforeCall: () => assertSourcesAvailable(deps, [...historicalSources, ...allowed]),
      onText: (delta) => input.onEvent({ type: 'text', delta }),
      onTool: (tool, summary) => {
        trace.push({ tool, summary });
        input.onEvent({ type: 'tool', tool, summary });
      },
    });
    await assertSourcesAvailable(deps, allowed);
    const parsed = parseCitations(text, allowed);
    const message = await deps.repos.chat.addMessage(input.threadId, {
      role: 'assistant',
      contentMd: parsed.text,
      citations: parsed.citations,
      toolTrace: trace,
    });
    input.onEvent({ type: 'done', message });
    return message;
  } catch (error) {
    input.onEvent({ type: 'error', message: errorText(error) });
    throw error;
  }
}
