// Web dev mode has no Wispr Flow: a small fixed history (relative to page load) exercises Settings › Wispr Flow,
// the backfill and the Dictations list. Rows cover every import rule (final, unfinished, dismissed, unknown app).
import type { Platform, WisprEntry } from './types';

const HOUR = 3_600_000;

export function createWebWispr(now: number): Platform['wispr'] {
  const row = (
    id: string,
    hoursAgo: number,
    text: string,
    app: [string, string] | null,
    status = 'formatted',
  ): WisprEntry => ({
    id: `web-wispr-${id}`,
    status,
    formattedText: status === 'formatted' ? text : null,
    asrText: text,
    app: app?.[0] ?? null,
    appName: app?.[1] ?? null,
    dictatedAt: now - hoursAgo * HOUR,
    numWords: text.split(/\s+/).length,
    isArchived: false,
  });
  const slack: [string, string] = ['com.tinyspeck.slackmacgap', 'Slack'];
  const notes: [string, string] = ['com.apple.Notes', 'Notes'];
  const whatsapp: [string, string] = ['net.whatsapp.WhatsApp', 'WhatsApp'];
  const history = [
    row('1', 52, 'Nuvio pricing: keep the annual discount at 20% and revisit after the Q1 numbers come in.', notes),
    row('2', 30, 'Ask Mert whether the Atlas migration can move the billing tables first.', slack),
    row('3', 28, 'Running ten minutes late, start without me.', whatsapp),
    row('4', 26, 'um', null, 'dismissed'),
    row('5', 20, 'Idea: a weekly digest of decisions across every project, sent on Friday afternoon.', null),
    row('6', 3, 'Hiring Q1: the second interview loop should include a pairing session with Deniz.', notes),
  ];
  return {
    async status() {
      return {
        state: 'ok',
        path: '~/Library/Application Support/Wispr Flow/flow.sqlite',
        error: null,
        appVersion: 'web',
        lastDictationAt: Math.max(...history.map((entry) => entry.dictatedAt)),
      };
    },
    async read({ sinceMs }) {
      return history.filter((entry) => entry.dictatedAt >= sinceMs).map((entry) => ({ ...entry }));
    },
  };
}
