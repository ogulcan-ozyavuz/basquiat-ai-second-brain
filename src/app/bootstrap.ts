import type { QueryClient } from '@tanstack/react-query';
import { migrate } from '../data/migrate';
import { createRepos } from '../data/repos';
import { invalidateForChange, createQueryClient } from '../data/query';
import { initPlatform } from '../platform';
import type { Platform } from '../platform/types';
import type { Repos } from '../data/repos/types';
import { toast } from '../design';
import { installQuitHandler } from './beforeQuit';
import { removeOrphanAttachments } from './attachmentCleanup';
import { DEFAULT_GLOBAL } from './keymap';

export async function applyStartupPreferences(platform: Platform, repos: Repos, route: string) {
  const [quickNote, quickTask, visible, defaultView] = await Promise.all([
    repos.settings.get('shortcuts.quickNote', DEFAULT_GLOBAL.quickNote),
    repos.settings.get('shortcuts.quickTask', DEFAULT_GLOBAL.quickTask),
    repos.settings.get('ui.showInMenuBar', true),
    repos.settings.get('ui.defaultView', '/notes'),
  ]);
  const result = await platform.shortcuts.update({ quickNote, quickTask });
  if (!result.ok) toast({ message: 'Could not register capture shortcut', tone: 'warning' });
  await platform.tray.setVisible(visible);
  return !route || route === '/'
    ? ['/notes', '/tasks', '/team', '/graph'].includes(defaultView)
      ? defaultView
      : '/notes'
    : null;
}

export async function initializeShell(
  platform: Platform,
  client: QueryClient,
  runMigrations: (db: Platform['db']) => Promise<unknown> = migrate,
) {
  if (platform.windowLabel === 'main') await runMigrations(platform.db);
  const repos = createRepos({
    db: platform.db,
    now: Date.now,
    emit(change) {
      // The platform echoes db://changed to the sender too, so the listener below is the single invalidation path.
      void platform.events.emit('db://changed', change).catch(console.error);
    },
  });
  const unlisten = await platform.events.listen('db://changed', (change) => {
    void invalidateForChange(client, change);
  });
  if (platform.windowLabel === 'main') {
    // Housekeeping must never block opening the app.
    await repos.notes.purgeTrashedBefore(Date.now() - 30 * 86400000).catch(() => {
      toast({ message: 'Could not empty old notes from the trash', tone: 'warning' });
    });
    // After the purge, so images only purged notes used go too. Not awaited: it only frees disk space.
    void removeOrphanAttachments(platform.db, platform.attachments, Date.now()).catch((error) =>
      console.warn('Could not clean up unused images', error),
    );
  }
  const forceOnboarding =
    typeof location !== 'undefined' &&
    (new URLSearchParams(location.search).get('onboarding') === '1' ||
      new URLSearchParams(location.hash.split('?')[1]).get('onboarding') === '1');
  const onboarding = forceOnboarding
    ? false
    : platform.kind === 'web' || (await repos.settings.get('onboarding.done', false));
  return { platform, client, repos, onboarding, dispose: unlisten };
}
export interface ShellServices {
  platform: Platform;
  client: QueryClient;
  repos: Repos;
  onboarding: boolean;
  dispose(): void;
}
let boot: Promise<ShellServices> | undefined;
export function bootstrap() {
  return (boot ??= initPlatform('main')
    .then(async (platform) => {
      const services = await initializeShell(platform, createQueryClient());
      await installQuitHandler(platform);
      try {
        const route = await applyStartupPreferences(platform, services.repos, location.hash.replace(/^#/, ''));
        if (route) history.replaceState(null, '', `${location.pathname}${location.search}#${route}`);
      } catch {
        toast({ message: 'Could not restore platform preferences', tone: 'warning' });
      }
      return services;
    })
    .catch((error) => {
      boot = undefined;
      throw error;
    }));
}
