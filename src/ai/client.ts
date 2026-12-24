import Anthropic from '@anthropic-ai/sdk';
import { AiAuthError, type AiClient } from './types';
import type { AiUsageRow } from '../data/types';
export function createAnthropicClient(opts: { apiKey: string; onUsage(row: AiUsageRow): void }): AiClient {
  const sdk = new Anthropic({ apiKey: opts.apiKey, dangerouslyAllowBrowser: true, maxRetries: 0 });
  const translate = (e: unknown): never => {
    if (e instanceof Anthropic.APIError && (e.status === 401 || e.status === 403)) throw new AiAuthError();
    throw e;
  };
  const usage = (m: Anthropic.Message, feature: AiUsageRow['feature']) =>
    opts.onUsage({
      feature,
      model: m.model,
      inputTokens: m.usage.input_tokens,
      outputTokens: m.usage.output_tokens,
      cacheReadTokens: m.usage.cache_read_input_tokens ?? 0,
    });
  return {
    async create(params, options) {
      try {
        const m = await sdk.messages.create(params, { signal: options.signal });
        usage(m, options.feature);
        return m;
      } catch (e) {
        return translate(e);
      }
    },
    async stream(params, options) {
      try {
        const stream = sdk.messages.stream(params, { signal: options.signal });
        stream.on('text', (delta) => options.onText?.(delta));
        const m = await stream.finalMessage();
        usage(m, options.feature);
        return m;
      } catch (e) {
        return translate(e);
      }
    },
    async listModels() {
      try {
        const result = [];
        for await (const m of sdk.models.list())
          result.push({ id: m.id, displayName: m.display_name, createdAt: m.created_at });
        return result;
      } catch (e) {
        return translate(e);
      }
    },
  };
}
