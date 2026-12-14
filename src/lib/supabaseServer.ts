import { createClient } from '@supabase/supabase-js';

/**
 * Server-side Supabase client.
 *
 * API routes (`src/app/api/**`) are bundled for a Node/server runtime, so they
 * must NOT import the browser/native client (`@/lib/supabase`): that one pulls
 * in AsyncStorage and `expo-sqlite/localStorage/install`, whose web worker
 * imports `wa-sqlite.wasm` and breaks server bundling.
 *
 * Kept sessionless — server requests are stateless, so there is nothing to persist.
 */
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL!;
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ??
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

export const supabaseServer = createClient(supabaseUrl, supabaseKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});
