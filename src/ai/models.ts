import type { AiClient, AiModelInfo } from './types';
export async function resolveModels(client: AiClient, prefs: { fast?: string; smart?: string }) {
  let available: AiModelInfo[] = [];
  try {
    available = await client.listModels();
  } catch {
    /* Offline aliases remain usable when connectivity returns. */
  }
  const choose = (pref: string | undefined, family: string) =>
    available.find((m) => m.id === pref)?.id ??
    [...available]
      .filter((m) => m.id.includes(family))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))[0]?.id ??
    'claude-' + family + '-4-5';
  return { fast: choose(prefs.fast, 'haiku'), smart: choose(prefs.smart, 'sonnet'), available };
}
