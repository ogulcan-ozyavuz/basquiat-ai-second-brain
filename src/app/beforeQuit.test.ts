import { expect, it, vi } from 'vitest';
import type { Platform } from '../platform/types';
import { installQuitHandler, onBeforeQuit } from './beforeQuit';

it('a quit request waits for every pending save before reporting ready, even if one fails', async () => {
  let quitRequested: (() => void) | undefined;
  const order: string[] = [];
  const platform = {
    events: {
      listen: async (_name: string, handler: () => void) => {
        quitRequested = handler;
        return () => {};
      },
    },
    quitReady: vi.fn(async () => {
      order.push('ready');
    }),
  } as unknown as Platform;
  await installQuitHandler(platform);
  const save = Promise.withResolvers<void>();
  const offSave = onBeforeQuit(() => save.promise.then(() => order.push('saved')));
  const offBroken = onBeforeQuit(async () => {
    throw new Error('disk full');
  });
  quitRequested!();
  await Promise.resolve();
  expect(platform.quitReady).not.toHaveBeenCalled();
  save.resolve();
  await vi.waitFor(() => expect(platform.quitReady).toHaveBeenCalledOnce());
  expect(order).toEqual(['saved', 'ready']);
  offSave();
  offBroken();
});
