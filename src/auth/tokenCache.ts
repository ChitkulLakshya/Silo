/**
 * Keeps the current access token in memory and lets concurrent callers share one fetch.
 *
 * Sharing is required, not only cheaper: on Android the Google library rejects a token
 * request when another starts before it settles, and loading the inbox sends many at once.
 */
export function createTokenCache(fetchToken: () => Promise<string>) {
  let current: string | null = null;
  let pending: Promise<string> | null = null;
  let generation = 0;

  return {
    async get(): Promise<string> {
      if (current) return current;
      if (!pending) {
        const startedIn = generation;
        const request = fetchToken()
          .then((token) => {
            // A sign-out while the request was in flight must win.
            if (startedIn === generation) current = token;
            return token;
          })
          .finally(() => {
            if (pending === request) pending = null;
          });
        pending = request;
      }
      return pending;
    },
    /** Returns whether the token was the current one; late callers with an old token are ignored. */
    invalidate(token: string): boolean {
      if (current !== token) return false;
      current = null;
      return true;
    },
    clear() {
      generation++;
      current = null;
      pending = null;
    },
  };
}
