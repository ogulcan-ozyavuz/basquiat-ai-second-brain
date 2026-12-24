import { useEffect, useState } from 'react';
import { onUiEvent } from './uiEvents';
export function SaveStatus({ noteId }: { noteId: string }) {
  const [status, setStatus] = useState('');
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    setStatus('');
    const stop = onUiEvent('basquiat:save-status', (event) => {
      if (event.noteId !== noteId) return;
      clearTimeout(timer);
      if (event.status === 'saving') timer = setTimeout(() => setStatus('Saving…'), 400);
      else {
        setStatus(event.status === 'saved' ? 'Saved' : '');
        if (event.status === 'saved') timer = setTimeout(() => setStatus(''), 1200);
      }
    });
    return () => {
      stop();
      clearTimeout(timer);
    };
  }, [noteId]);
  return (
    <span role="status" className="shrink-0 text-caption text-fg-3">
      {status}
    </span>
  );
}
