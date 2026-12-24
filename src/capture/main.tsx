import '../design/tokens.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClientProvider } from '@tanstack/react-query';
import { CapturePanel } from './CapturePanel';
import { initPlatform } from '../platform';
import { installQuitHandler } from '../app/beforeQuit';
import { createRepos } from '../data/repos';
import { createQueryClient, invalidateForChange, ReposProvider } from '../data/query';

async function bootstrap() {
  const platform = await initPlatform('capture');
  const client = createQueryClient();
  const repos = createRepos({
    db: platform.db,
    now: Date.now,
    emit: (change) => {
      void platform.events.emit('db://changed', change);
    },
  });
  await platform.events.listen('db://changed', (change) => {
    void invalidateForChange(client, change);
  });
  await installQuitHandler(platform);
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <QueryClientProvider client={client}>
        <ReposProvider repos={repos}>
          <CapturePanel />
        </ReposProvider>
      </QueryClientProvider>
    </StrictMode>,
  );
}
void bootstrap().catch((error) => {
  const root = document.getElementById('root');
  if (root) root.textContent = `Could not open capture: ${error instanceof Error ? error.message : String(error)}`;
});
