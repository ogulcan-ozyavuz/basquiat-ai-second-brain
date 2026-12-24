import Anthropic from '@anthropic-ai/sdk';
import { afterEach, expect, it, vi } from 'vitest';
import { createAnthropicClient } from './client';
import { AiAuthError } from './types';
import { reply } from './testing/fakeClient';
import { resolveModels } from './models';
const sdk = vi.hoisted(() => ({ options: vi.fn(), create: vi.fn(), stream: vi.fn(), list: vi.fn() }));
vi.mock('@anthropic-ai/sdk', () => {
  class APIError extends Error {
    constructor(public status: number) {
      super('API failure');
    }
  }
  class Client {
    static APIError = APIError;
    messages = { create: sdk.create, stream: sdk.stream };
    models = { list: sdk.list };
    constructor(options: unknown) {
      sdk.options(options);
    }
  }
  return { default: Client };
});
afterEach(() => vi.clearAllMocks());
it('uses direct browser access, disables retries, forwards cache and records response usage', async () => {
  const result = reply([{ type: 'text', text: 'Done', citations: null }]);
  result.model = 'haiku';
  result.usage.input_tokens = 12;
  result.usage.output_tokens = 3;
  result.usage.cache_read_input_tokens = 7;
  sdk.create.mockResolvedValue(result);
  const onUsage = vi.fn();
  const client = createAnthropicClient({ apiKey: 'key', onUsage });
  const params = {
    model: 'haiku',
    max_tokens: 20,
    system: [{ type: 'text' as const, text: 'Cached', cache_control: { type: 'ephemeral' as const } }],
    messages: [{ role: 'user' as const, content: 'Hello' }],
  };
  const controller = new AbortController();
  await client.create(params, { feature: 'classify', signal: controller.signal });
  expect(sdk.options).toHaveBeenCalledWith({ apiKey: 'key', dangerouslyAllowBrowser: true, maxRetries: 0 });
  expect(sdk.create).toHaveBeenCalledWith(params, { signal: controller.signal });
  expect(onUsage).toHaveBeenCalledWith({
    feature: 'classify',
    model: 'haiku',
    inputTokens: 12,
    outputTokens: 3,
    cacheReadTokens: 7,
  });
});
it('streams text deltas and accounts for final usage exactly once', async () => {
  const message = reply([{ type: 'text', text: 'Hello', citations: null }]);
  sdk.stream.mockReturnValue({
    on: (_event: string, callback: (delta: string) => void) => {
      callback('Hel');
      callback('lo');
    },
    finalMessage: async () => message,
  });
  const onUsage = vi.fn(),
    onText = vi.fn();
  const client = createAnthropicClient({ apiKey: 'key', onUsage });
  expect(await client.stream({ model: 'smart', max_tokens: 20, messages: [] }, { feature: 'ask', onText })).toBe(
    message,
  );
  expect(onText.mock.calls).toEqual([['Hel'], ['lo']]);
  expect(onUsage).toHaveBeenCalledOnce();
});
it('lists all model pages and falls back on unavailable discovery', async () => {
  sdk.list.mockReturnValue(
    (async function* () {
      yield { id: 'haiku-new', display_name: 'Fast', created_at: '2026-12-01' };
      yield { id: 'sonnet-new', display_name: 'Smart', created_at: '2026-11-01' };
    })(),
  );
  const client = createAnthropicClient({ apiKey: 'key', onUsage: () => {} });
  expect(await resolveModels(client, {})).toMatchObject({ fast: 'haiku-new', smart: 'sonnet-new' });
  sdk.list.mockImplementation(() => {
    throw new Error('offline');
  });
  expect(await resolveModels(client, {})).toEqual({
    fast: 'claude-haiku-4-5',
    smart: 'claude-sonnet-4-5',
    available: [],
  });
});
it.each([401, 403])('maps %i to AiAuthError', async (status) => {
  sdk.create.mockRejectedValue(new (Anthropic.APIError as unknown as new (status: number) => Error)(status));
  const client = createAnthropicClient({ apiKey: 'key', onUsage: () => {} });
  await expect(
    client.create({ model: 'fast', max_tokens: 10, messages: [] }, { feature: 'classify' }),
  ).rejects.toBeInstanceOf(AiAuthError);
});
