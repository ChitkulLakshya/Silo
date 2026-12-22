export type SqlValue = string | number | null;

/** The slice of SQLite that MailStore needs, so the same SQL runs on devices, on web and in tests. */
export interface SqlDatabase {
  exec(sql: string): Promise<void>;
  /** Resolves the number of rows changed. */
  run(sql: string, params?: SqlValue[]): Promise<number>;
  all<T>(sql: string, params?: SqlValue[]): Promise<T[]>;
}
