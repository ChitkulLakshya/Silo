import type { Database } from 'sql.js';
import { SqlDatabase } from './sql';

/** Adapts sql.js (SQLite compiled to WebAssembly), used on web and in tests. */
export const fromSqlJs = (db: Database): SqlDatabase => ({
  async exec(sql) {
    db.exec(sql);
  },
  async run(sql, params = []) {
    db.run(sql, params);
    return db.getRowsModified();
  },
  async all<T>(sql: string, params: (string | number | null)[] = []) {
    const statement = db.prepare(sql);
    try {
      statement.bind(params);
      const rows: T[] = [];
      while (statement.step()) rows.push(statement.getAsObject() as T);
      return rows;
    } finally {
      statement.free();
    }
  },
});
