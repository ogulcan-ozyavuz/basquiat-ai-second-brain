import { useNavigate } from 'react-router';
import { Button, EmptyState } from '../../design';
import { NotesTimelinePage } from '../notes/NotesTimelinePage';

/** Library › Dictations (PRODUCT F16): every note that came from a Wispr Flow dictation. */
export function DictationsPage() {
  const navigate = useNavigate();
  return (
    <NotesTimelinePage
      scope="dictations"
      title="Dictations"
      baseFilter={{ sourceDetail: 'wispr' }}
      empty={
        <EmptyState
          title="No dictations yet"
          action={
            <Button variant="secondary" onClick={() => navigate('?settings=wispr')}>
              Wispr Flow settings
            </Button>
          }
        >
          Dictate anywhere with Wispr Flow and each dictation lands here as a note, filed like the rest.
        </EmptyState>
      }
    />
  );
}
