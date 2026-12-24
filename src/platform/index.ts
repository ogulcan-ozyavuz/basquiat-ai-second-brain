import type { Platform, WindowLabel } from './types';
import { createTauriPlatform } from './tauri';
import { createWebPlatform } from './web';

let platform: Platform | undefined;
let initializing: Promise<Platform> | undefined;

/** Creates one platform per webview, including concurrent initialization callers. */
export function initPlatform(windowLabel: WindowLabel): Promise<Platform> {
  initializing ??= ('__TAURI_INTERNALS__' in window ? createTauriPlatform(windowLabel) : createWebPlatform(windowLabel))
    .then((created) => {
      platform = created;
      return created;
    })
    .catch((error) => {
      initializing = undefined;
      throw error;
    });
  return initializing;
}

export function getPlatform(): Platform {
  if (!platform) throw new Error('Platform has not been initialized');
  return platform;
}

export type * from './types';
