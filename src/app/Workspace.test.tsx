// @vitest-environment jsdom
import { act, cleanup, render, screen, fireEvent } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { makeRepos } from '../data/repos/testkit';
import { createQueryClient } from '../data/query';
import { createWebPlatform } from '../platform/web';
import { useAiRuntime } from '../features/ask/AiRuntimeContext';
import { Workspace } from './App';
vi.mock('./Shell', () => ({ Shell: () => <div>Main workspace</div> }));
vi.mock('../features/onboarding/Onboarding', () => ({
  Onboarding: () => <div>Onboarding runtime: {useAiRuntime().availability()}</div>,
}));
vi.mock('../capture/CapturePanel', () => ({
  CapturePanel: ({ mode, onClose }: { mode: string; onClose(): void }) => (
    <div role="dialog" aria-label={'Capture ' + mode}>
      <button onClick={onClose}>Dismiss capture</button>
    </div>
  ),
}));
afterEach(cleanup);
it('readies capture before onboarding, provides real runtime, and ignores native capture broadcasts', async () => {
  const fixture = await makeRepos();
  const platform = await createWebPlatform('main', fixture.db);
  let ready = false;
  platform.signalReady = async () => {
    ready = true;
  };
  const services = { platform, repos: fixture.repos, client: createQueryClient(), onboarding: false, dispose() {} };
  const view = render(<Workspace services={services} />);
  expect(await screen.findByText('Onboarding runtime: no_key')).toBeTruthy();
  expect(ready).toBe(true);
  await act(() => platform.events.emit('capture://open', { mode: 'task' }));
  expect(screen.getByRole('dialog', { name: 'Capture task' })).toBeTruthy();
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss capture' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  view.unmount();
  const nativeView = render(<Workspace services={{ ...services, platform: { ...platform, kind: 'tauri' } }} />);
  await screen.findByText('Onboarding runtime: no_key');
  await act(() => platform.events.emit('capture://open', { mode: 'note' }));
  expect(screen.queryByRole('dialog')).toBeNull();
  nativeView.unmount();
  fixture.close();
});
