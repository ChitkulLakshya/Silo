import * as Crypto from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import * as SQLite from 'expo-sqlite';
import { SqlDatabase } from './sql';

const DATABASE_NAME = 'silo.db';
const KEY_NAME = 'silo_database_key';

async function deleteDatabase() {
  // Rejects when there is no file, which is the outcome wanted anyway.
  await SQLite.deleteDatabaseAsync(DATABASE_NAME).catch(() => {});
}

async function getEncryptionKey(): Promise<string> {
  const saved = await SecureStore.getItemAsync(KEY_NAME);
  if (saved) return saved;

  // Without its key an existing file (say, restored from a backup) is unreadable. Start over.
  await deleteDatabase();
  const bytes = await Crypto.getRandomBytesAsync(32);
  const key = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  await SecureStore.setItemAsync(KEY_NAME, key, {
    keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
  });
  return key;
}

/** Opens the on-device database, encrypted with a key kept in the Keychain or Android Keystore. */
export async function openDatabase(): Promise<SqlDatabase> {
  const key = await getEncryptionKey();
  const db = await SQLite.openDatabaseAsync(DATABASE_NAME);
  try {
    // SQLCipher needs the key before any other statement.
    await db.execAsync(`PRAGMA key = "x'${key}'"; PRAGMA journal_mode = WAL;`);
  } catch (error) {
    await db.closeAsync().catch(() => {});
    throw error;
  }
  return {
    exec: (sql) => db.execAsync(sql),
    run: async (sql, params = []) => (await db.runAsync(sql, params)).changes,
    all: <T>(sql: string, params: (string | number | null)[] = []) => db.getAllAsync<T>(sql, params),
  };
}

/** Last resort when the database cannot be opened. Loses mail that was not sent yet. */
export async function resetDatabase(): Promise<void> {
  await deleteDatabase();
  await SecureStore.deleteItemAsync(KEY_NAME);
}
