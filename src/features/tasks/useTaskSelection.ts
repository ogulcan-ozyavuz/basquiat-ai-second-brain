import { useSearchParams } from 'react-router';
export function useTaskSelection() {
  const [params, setParams] = useSearchParams();
  const selectTask = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set('task', id);
    else next.delete('task');
    setParams(next, { replace: true });
  };
  return [params.get('task'), selectTask] as const;
}
