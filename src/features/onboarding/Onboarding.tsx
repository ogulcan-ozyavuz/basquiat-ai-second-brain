import { useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { useRepos } from '../../data/query';
import { Button, ObsidianButton } from '../../design';
import { getPlatform } from '../../platform';
import { ApiKeyField } from '../settings/AiSection';
import { TeamSection } from '../settings/TeamSection';
import { useSettingsAction } from '../settings/controls';
import { ShortcutsStep } from './steps/ShortcutsStep';

export function Onboarding({ onDone }: { onDone(): void }) {
  const [step, setStep] = useState(0);
  const repos = useRepos();
  const action = useSettingsAction();
  const titles = [
    'Your notes, organized for you',
    'One shortcut away',
    'A little help from AI',
    'Better with your team',
  ];
  function finish() {
    void action.run(async () => {
      await repos.categories.seedDefaults();
      await getPlatform().autostart.setEnabled(true);
      await repos.settings.set('onboarding.done', true);
      onDone();
    });
  }
  return (
    <main className="sky-surface fixed inset-0 z-40 flex items-center justify-center overflow-auto p-8">
      <section
        aria-label="Welcome to Basquiat"
        className="my-auto w-130 max-w-full rounded-2xl border border-glass-edge bg-glass p-8 shadow-e3 backdrop-blur-xl"
      >
        <div className="mb-8 flex justify-center">
          <span aria-hidden className="relative block size-14 rounded-pill border-4 border-ink bg-surface">
            <span className="absolute right-2 top-2 size-4.5 rounded-pill bg-ink" />
            <span className="absolute -left-1 bottom-1 size-3.5 rounded-pill border-2 border-surface bg-id-violet" />
          </span>
        </div>
        <h1 className={`mb-5 ${step === 0 ? 'text-display text-center' : 'text-title-lg'}`}>{titles[step]}</h1>
        <div className="max-h-[45vh] overflow-auto">
          {step === 0 && (
            <p className="mx-auto max-w-90 text-center text-body text-fg-2">
              Catch a thought. Find its connections. Keep your notes, ideas, and next steps together — on your Mac.
            </p>
          )}
          {step === 1 && <ShortcutsStep />}
          {step === 2 && <ApiKeyField showModels={false} onSaved={() => setStep(3)} />}
          {step === 3 && <TeamSection />}
          {action.errorBanner}
        </div>
        <footer className="mt-8 flex items-center justify-between gap-3">
          {step > 0 ? (
            <Button variant="ghost" disabled={action.busy} onClick={() => setStep(step - 1)}>
              Back
            </Button>
          ) : (
            <span />
          )}
          {step === 2 ? (
            <Button onClick={() => setStep(3)}>Skip for now</Button>
          ) : step === 3 ? (
            <div className="flex gap-2">
              <Button variant="ghost" disabled={action.busy} onClick={finish}>
                Skip
              </Button>
              <ObsidianButton loading={action.busy} onClick={finish}>
                Start taking notes
              </ObsidianButton>
            </div>
          ) : (
            <ObsidianButton icon={<ArrowRight size={16} strokeWidth={1.75} />} onClick={() => setStep(step + 1)}>
              {step === 0 ? 'Get started' : 'Continue'}
            </ObsidianButton>
          )}
        </footer>
        <div aria-label={`Step ${step + 1} of 4`} className="mt-7 flex justify-center gap-1.5">
          {titles.map((title, index) => (
            <span key={title} className={`h-1.5 rounded-pill ${step === index ? 'w-4 bg-ink' : 'w-1.5 bg-fg-4/40'}`} />
          ))}
        </div>
      </section>
    </main>
  );
}
