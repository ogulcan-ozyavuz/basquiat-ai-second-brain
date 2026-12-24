import type Anthropic from '@anthropic-ai/sdk';
import type { AiClient, AiCallOptions, AiModelInfo } from '../types';
export function reply(content: Anthropic.Message['content']): Anthropic.Message {
  return {
    id: 'message',
    type: 'message',
    role: 'assistant',
    model: 'fake',
    content,
    stop_reason: 'end_turn',
    stop_sequence: null,
    usage: { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
  } as Anthropic.Message;
}
export function toolReply(name: string, input: unknown): Anthropic.Message {
  return reply([{ type: 'tool_use', id: 'tool', name, input, caller: { type: 'direct' } }]);
}
/**
 * Requests the real API (version 2026-10-21, sent by SDK 1.x) answers with 400 on the models we resolve to.
 * Checked on every fake call so each agent test also proves its request would be accepted.
 */
export function assertAcceptedRequest(params: Anthropic.MessageCreateParamsNonStreaming) {
  for (const removed of ['temperature', 'top_p', 'top_k'])
    if (removed in params) throw new Error(`API 2026-10-21 rejects ${removed}`);
  const choice = params.tool_choice?.type;
  if (choice === 'tool' || choice === 'any') throw new Error(`Sonnet/Opus 5.5+ reject tool_choice ${choice}`);
  if (params.messages[0]?.role !== 'user') throw new Error('The first message must be a user turn');
  if (params.messages.at(-1)?.role === 'assistant') throw new Error('Assistant prefill is rejected on Haiku 5.5');
}
export class FakeClient implements AiClient {
  requests: Array<{ params: Anthropic.MessageCreateParamsNonStreaming; opts: AiCallOptions }> = [];
  models: AiModelInfo[] = [];
  constructor(public responses: Array<Anthropic.Message | Error> = []) {}
  async create(params: Anthropic.MessageCreateParamsNonStreaming, opts: AiCallOptions) {
    assertAcceptedRequest(params);
    this.requests.push({ params: structuredClone(params), opts });
    const response = this.responses.shift();
    if (!response) throw new Error('Fake client exhausted');
    if (response instanceof Error) throw response;
    return response;
  }
  async stream(
    params: Anthropic.MessageCreateParamsNonStreaming,
    opts: AiCallOptions & { onText?: (delta: string) => void },
  ) {
    const response = await this.create(params, opts);
    for (const block of response.content) if (block.type === 'text') opts.onText?.(block.text);
    return response;
  }
  async listModels() {
    return this.models;
  }
}
