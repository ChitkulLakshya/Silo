import initSqlJs from 'sql.js/dist/sql-wasm-inline.js';
import { SqlDatabase } from './sql';
import { fromSqlJs } from './sqlJs';

/**
 * On web, mail lives in memory and is gone after a reload, like the web session itself: any
 * script on the page could read browser storage. expo-sqlite is not an option here because it
 * needs cross-origin isolation, which cuts the page off from Google's sign-in popup.
 */
export async function openDatabase(): Promise<SqlDatabase> {
  const { Database } = await initSqlJs();
  return fromSqlJs(new Database());
}

export const openDemoDatabase = openDatabase;

export async function resetDatabase(): Promise<void> {}
