// React data access: repos via context + TanStack Query caching invalidated by table (PRODUCT.md §11.6).
// Mutations call repos directly; the repo's emit() invalidates every query that declared an affected table.
import { QueryClient, useQuery, type UseQueryOptions } from '@tanstack/react-query';
import { createContext, useContext, type ReactNode } from 'react';
import type { Repos } from './repos/types';
import type { DbChange, TableName } from './types';

const ReposContext = createContext<Repos | null>(null);

export function ReposProvider({ repos, children }: { repos: Repos; children: ReactNode }) {
  return <ReposContext.Provider value={repos}>{children}</ReposContext.Provider>;
}

export function useRepos(): Repos {
  const repos = useContext(ReposContext);
  if (!repos) throw new Error('useRepos() called outside <ReposProvider>');
  return repos;
}

/**
 * Cached read. `tables` lists every table the read depends on; any DbChange touching one of them refetches it.
 * Example: useRepoQuery(['notes', filter], ['notes', 'note_people'], (r) => r.notes.list(filter, page)).
 */
export function useRepoQuery<T>(
  key: readonly unknown[],
  tables: TableName[],
  read: (repos: Repos) => Promise<T>,
  options?: Omit<UseQueryOptions<T>, 'queryKey' | 'queryFn' | 'meta'>,
) {
  const repos = useRepos();
  return useQuery({ queryKey: key, queryFn: () => read(repos), meta: { tables }, ...options });
}

export function invalidateForChange(client: QueryClient, change: DbChange): Promise<void> {
  return client.invalidateQueries({
    predicate: (query) => {
      const tables = query.meta?.tables as TableName[] | undefined;
      return tables?.some((t) => change.tables.includes(t)) ?? false;
    },
  });
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, refetchOnWindowFocus: false, retry: false } },
  });
}
