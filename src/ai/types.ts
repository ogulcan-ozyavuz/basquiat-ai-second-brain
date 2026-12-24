// AI client contract (PRODUCT.md §10.1). Production: Anthropic SDK; tests inject a fake.
import type Anthropic from '@anthropic-ai/sdk';
import type { AiFeature } from '../data/types';

export interface AiCallOptions {
  /** Usage is recorded under this feature (ai_usage). */
  feature: AiFeature;
  signal?: AbortSignal;
}

export interface AiModelInfo {
  id: string;
  displayName: string;
  createdAt: string;
}

export interface AiClient {
  create(params: Anthropic.MessageCreateParamsNonStreaming, opts: AiCallOptions): Promise<Anthropic.Message>;
  /** Streams text deltas through onText and resolves with the final message (including tool_use blocks). */
  stream(
    params: Anthropic.MessageCreateParamsNonStreaming,
    opts: AiCallOptions & { onText?: (delta: string) => void },
  ): Promise<Anthropic.Message>;
  listModels(): Promise<AiModelInfo[]>;
}

/** Thrown by the client for HTTP 401/403 so the queue can pause (PRODUCT §10.2). */
export class AiAuthError extends Error {
  constructor(message = 'Anthropic API key is invalid') {
    super(message);
    this.name = 'AiAuthError';
  }
}
