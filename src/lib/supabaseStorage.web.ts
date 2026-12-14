/**
 * Web auth storage for the Supabase client.
 *
 * Uses `window.localStorage` directly instead of
 * `expo-sqlite/localStorage/install`, so web bundles don't pull in
 * `expo-sqlite`'s WASM SQLite worker (which Metro cannot resolve for the
 * server-runtime API route bundle).
 *
 * Falls back to an in-memory store during SSR, where `window` doesn't exist.
 */
const memoryStore = new Map<string, string>();

const store = {
  getItem(key: string): string | null {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
    return memoryStore.get(key) ?? null;
  },
  setItem(key: string, value: string): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
      return;
    }
    memoryStore.set(key, value);
  },
  removeItem(key: string): void {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
      return;
    }
    memoryStore.delete(key);
  },
};

export default store;
