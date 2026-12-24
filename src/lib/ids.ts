import { monotonicFactory } from 'ulid';

/** Time-sortable ULID; monotonic so ids created in the same millisecond keep creation order. */
export const newId: () => string = monotonicFactory();
