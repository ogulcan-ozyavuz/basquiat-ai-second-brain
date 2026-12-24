// Database access contract (PRODUCT.md §11.3). Repositories depend only on this interface.
// Placeholders are positional `?`. Booleans are stored as 0/1 by every driver.

export type SqlValue = string | number | boolean | null;

export interface Statement {
  sql: string;
  params?: SqlValue[];
}

export interface ExecResult {
  changes: number;
  lastInsertRowid: number;
}

export interface Db {
  select<T = Record<string, unknown>>(sql: string, params?: SqlValue[]): Promise<T[]>;
  execute(sql: string, params?: SqlValue[]): Promise<ExecResult>;
  /** Runs all statements in one transaction; rolls back and rejects if any fails. */
  batch(statements: Statement[]): Promise<void>;
}
