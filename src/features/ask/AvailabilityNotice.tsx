import { useNavigate } from 'react-router';
import type { AiAvailability } from '../../ai/runtime';
import { Banner, Button } from '../../design';

const COPY: Record<Exclude<AiAvailability, 'ready'>, string> = {
  no_key: 'Add an Anthropic API key to turn on AI organizing and Ask AI.',
  offline: "You're offline. Notes save locally; AI will catch up when you're back.",
  auth_error: 'Your Anthropic API key was rejected. Update it to resume AI.',
};

/** DESIGN §6.22 / §13: warning banner whenever AI can't run. `message` overrides the copy (e.g. Summary tab). */
export function AvailabilityNotice({ availability, message }: { availability: AiAvailability; message?: string }) {
  const navigate = useNavigate();
  if (availability === 'ready') return null;
  return (
    <Banner
      tone="warning"
      action={
        availability !== 'offline' && (
          <Button size="sm" variant="secondary" onClick={() => navigate('?settings=ai')}>
            Open settings
          </Button>
        )
      }
    >
      {availability === 'no_key' && message ? message : COPY[availability]}
    </Banner>
  );
}
