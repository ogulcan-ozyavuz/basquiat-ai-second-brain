// Loaded only by the explicit aiDemo=1 flag in a development web build.
import { FakeClient, reply, toolReply } from '../../ai/testing/fakeClient';
import type { AiClient } from '../../ai/types';
import type { Repos } from '../../data/repos/types';
export function createDemoClient(repos: Repos): AiClient {
  const client = new FakeClient();
  client.stream = async (params, options) => {
    options.signal?.throwIfAborted();
    const last = params.messages.at(-1);
    const hasResult = Array.isArray(last?.content) && last.content.some((block) => block.type === 'tool_result');
    if (!hasResult)
      return options.feature === 'ask'
        ? toolReply('search_notes', { query: 'Nuvio pricing', limit: 5 })
        : toolReply('replace_note', {
            body_md:
              '## Pricing decision\n\nLaunch Nuvio Pro at **$19 per month**, with a **14-day free trial**.\n\n- @ayse updates the pricing page.\n- @mert implements billing.\n\nKeep pricing simple and revisit after the first month.',
          });
    const pricing = (await repos.notes.findByTitlePrefix('Nuvio pricing sync'))[0];
    const text =
      options.feature === 'ask'
        ? `You decided to launch **Nuvio Pro at $19/month**, with a **14-day free trial**. ${pricing ? `[[cite:note:${pricing.id}]]` : ''}\n\nAyşe will update the pricing page; Mert will implement billing. The goal is a simple starting point that reduces adoption friction.`
        : 'I tightened the decision and separated the next steps. Review the changes below before applying them.';
    for (const word of text.split(/(?<=\s)/)) {
      options.signal?.throwIfAborted();
      const { promise, resolve } = Promise.withResolvers<void>();
      setTimeout(resolve, 18);
      await promise;
      options.onText?.(word);
    }
    return reply([{ type: 'text', text, citations: null }]);
  };
  return client;
}
