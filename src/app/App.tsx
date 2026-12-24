import { useEffect, useState } from 'react';
import { HashRouter } from 'react-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { ReposProvider } from '../data/query';
import { startAiRuntime, type AiRuntime } from '../ai/runtime';
import { AiRuntimeProvider } from '../features/ask/AiRuntimeContext';
import { startWisprSync } from '../features/wispr/sync';
import { Onboarding } from '../features/onboarding/Onboarding';
import { TooltipProvider, Toaster, Button, toast } from '../design';
import { bootstrap, type ShellServices } from './bootstrap';
import { Shell } from './Shell';
import { CapturePanel } from '../capture/CapturePanel';
import { RegionBoundary } from './RegionBoundary';
import type { CaptureMode } from '../platform/types';

export function Workspace({ services }: { services: ShellServices }) {
  const [onboarded, setOnboarded] = useState(services.onboarding);
  const [runtime, setRuntime] = useState<AiRuntime | null>(null);
  const [capture, setCapture] = useState<CaptureMode | null>(null);
  const [startupError, setStartupError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let disposed = false;
    let next: AiRuntime | undefined;
    const stops: Array<() => void> = [];
    async function start() {
      const { platform, repos } = services;
      const navigation = await platform.events.listen('main://navigate', ({ route }) => {
        window.location.hash = route;
      });
      if (disposed) {
        navigation();
        return;
      }
      stops.push(navigation);
      const captureListener = await platform.events.listen('capture://open', ({ mode }) => {
        if (platform.kind === 'web') setCapture(mode);
      });
      if (disposed) {
        captureListener();
        return;
      }
      stops.push(captureListener);
      next = startAiRuntime({ platform, repos });
      stops.push(startWisprSync({ platform, repos }).stop);
      await platform.signalReady();
      if (!disposed) setRuntime(next);
    }
    void start().catch(() => {
      next?.stop();
      stops.forEach((stop) => stop());
      if (!disposed) setStartupError(true);
    });
    return () => {
      disposed = true;
      next?.stop();
      stops.forEach((stop) => stop());
    };
  }, [services, attempt]);
  return (
    <QueryClientProvider client={services.client}>
      <ReposProvider repos={services.repos}>
        <TooltipProvider>
          {startupError ? (
            <div role="alert" className="p-8">
              <p>Could not initialize the workspace.</p>
              <Button
                onClick={() => {
                  setStartupError(false);
                  setAttempt((value) => value + 1);
                }}
              >
                Try again
              </Button>
            </div>
          ) : runtime ? (
            <AiRuntimeProvider runtime={runtime}>
              {!onboarded ? (
                <Onboarding
                  onDone={() => {
                    void services.repos.settings
                      .set('onboarding.done', true)
                      .then(() => setOnboarded(true))
                      .catch(() => toast({ message: 'Could not finish setup', tone: 'warning' }));
                  }}
                />
              ) : (
                <HashRouter>
                  <Shell services={services} />
                </HashRouter>
              )}
              {services.platform.kind === 'web' && capture && (
                <RegionBoundary name="quick capture">
                  <CapturePanel embedded mode={capture} onClose={() => setCapture(null)} />
                </RegionBoundary>
              )}
            </AiRuntimeProvider>
          ) : (
            <div className="p-8 text-body text-fg-3">Opening workspace…</div>
          )}
          <Toaster />
        </TooltipProvider>
      </ReposProvider>
    </QueryClientProvider>
  );
}
export function App() {
  const [services, setServices] = useState<ShellServices | null>(null);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let mounted = true;
    void bootstrap()
      .then((value) => {
        if (mounted) setServices(value);
      })
      .catch(() => {
        if (mounted) setError(true);
      });
    return () => {
      mounted = false;
    };
  }, [attempt]);
  if (error)
    return (
      <div role="alert" className="p-8 text-body">
        <h1 className="text-title">Could not open your workspace</h1>
        <p className="my-3 text-fg-3">Your notes have not been changed.</p>
        <Button
          onClick={() => {
            setError(false);
            setAttempt((value) => value + 1);
          }}
        >
          Try again
        </Button>
      </div>
    );
  return services ? (
    <Workspace services={services} />
  ) : (
    <div className="p-8 text-body text-fg-3">Opening workspace…</div>
  );
}
