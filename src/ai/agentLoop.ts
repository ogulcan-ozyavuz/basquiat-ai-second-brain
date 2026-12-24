import type Anthropic from '@anthropic-ai/sdk';
import type { z } from 'zod';
import type { AiClient } from './types';
import type { AiFeature } from '../data/types';
import { tool } from './schemas';
import { errorText } from './deps';
export type AgentTool = { schema: z.ZodType; description: string; execute(input: unknown): Promise<unknown> };
export async function agentLoop(input: {
  client: AiClient;
  model: string;
  feature: AiFeature;
  system: Anthropic.TextBlockParam[];
  messages: Anthropic.MessageParam[];
  tools: Record<string, AgentTool>;
  signal?: AbortSignal;
  onText(delta: string): void;
  onTool?(name: string, summary: string): void;
  beforeCall?(): Promise<void>;
}) {
  const messages = [...input.messages];
  let text = '';
  for (let round = 0; round <= 8; round++) {
    input.signal?.throwIfAborted();
    await input.beforeCall?.();
    const result = await input.client.stream(
      {
        model: input.model,
        // Thinking plus a full replace_note body for a 20k-character note; streamed, so no request timeout.
        max_tokens: 16000,
        system: input.system,
        messages,
        tools: Object.entries(input.tools).map(([name, t]) => tool(name, t.schema, t.description)),
        tool_choice: round === 8 ? { type: 'none' } : { type: 'auto' },
      },
      {
        feature: input.feature,
        signal: input.signal,
        onText: (delta) => {
          text += delta;
          input.onText(delta);
        },
      },
    );
    const calls = result.content.filter((b) => b.type === 'tool_use');
    if (!calls.length || round === 8) return text;
    messages.push({ role: 'assistant', content: result.content });
    const results: Anthropic.ToolResultBlockParam[] = [];
    for (const call of calls) {
      input.signal?.throwIfAborted();
      const t = input.tools[call.name];
      try {
        if (!t) throw new Error('Unknown tool');
        const parsed = t.schema.parse(call.input);
        input.onTool?.(call.name, 'Running ' + call.name.replaceAll('_', ' '));
        const value = await t.execute(parsed);
        results.push({ type: 'tool_result', tool_use_id: call.id, content: JSON.stringify(value ?? null) });
      } catch (e) {
        if (input.signal?.aborted) throw e;
        results.push({ type: 'tool_result', tool_use_id: call.id, is_error: true, content: errorText(e) });
      }
    }
    messages.push({ role: 'user', content: results });
  }
  return text;
}
