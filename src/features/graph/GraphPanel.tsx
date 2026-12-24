import type { PanelContext } from '../../app/context';
import { GraphView } from './GraphView';
export function GraphPanel({ context }: { context: PanelContext }) {
  return (
    <GraphView key={context.kind === 'note' ? context.noteId : JSON.stringify(context.filter)} context={context} />
  );
}
