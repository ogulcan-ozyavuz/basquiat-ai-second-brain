// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest';
import { BroadcastChannel } from 'node:worker_threads';
import type { Db } from '../data/db';
import { createWebPlatform } from './web';

const db: Db = {
  select: async () => [],
  execute: async () => ({ changes: 0, lastInsertRowid: 0 }),
  batch: async () => {},
};
const channels: BroadcastChannel[] = [];
vi.stubGlobal(
  'BroadcastChannel',
  class extends BroadcastChannel {
    constructor(name: string) {
      super(name);
      channels.push(this);
    }
  },
);
afterEach(() => {
  for (const channel of channels.splice(0)) channel.close();
  localStorage.clear();
});

test('events_reach_sender_and_other_listeners', async () => {
  const a = await createWebPlatform('main', db);
  const b = await createWebPlatform('capture', db);
  const received: string[] = [];
  await a.events.listen('capture://open', (p) => received.push(`a:${p.mode}`));
  await a.events.listen('capture://open', (p) => received.push(`a2:${p.mode}`));
  await b.events.listen('capture://open', (p) => received.push(`b:${p.mode}`));
  await a.capture.show('task');
  await vi.waitFor(() => expect(received).toEqual(['a:task', 'a2:task', 'b:task']));
});
test('unlisten_stops_delivery', async () => {
  const p = await createWebPlatform('main', db);
  const received: string[] = [];
  const off = await p.events.listen('main://navigate', (e) => received.push(e.route));
  await p.main.show('/notes');
  off();
  await p.main.show('/tasks');
  expect(received).toEqual(['/notes']);
});
test('keychain_roundtrip_localStorage', async () => {
  const p = await createWebPlatform('main', db);
  expect(await p.keychain.getApiKey()).toBeNull();
  await p.keychain.setApiKey('test-key');
  expect(localStorage.getItem('dev.anthropicKey')).toBe('test-key');
  expect(await p.keychain.getApiKey()).toBe('test-key');
  await p.keychain.deleteApiKey();
  expect(await p.keychain.getApiKey()).toBeNull();
});
test('web_unavailable_operations_reject_and_hide_emits_nothing', async () => {
  const p = await createWebPlatform('main', db);
  const handler = vi.fn();
  await p.events.listen('capture://open', handler);
  await p.capture.hide({ restoreFocus: true });
  expect(handler).not.toHaveBeenCalled();
  await expect(p.backup.now()).rejects.toThrow('Not available in web mode');
  await expect(p.files.writeFiles('/tmp', [])).rejects.toThrow('Not available in web mode');
  expect(await p.files.pickDirectory()).toBeNull();
  expect(await p.dbPath()).toBe(':memory:');
  await p.autostart.setEnabled(true);
  expect(await p.autostart.isEnabled()).toBe(true);
});
