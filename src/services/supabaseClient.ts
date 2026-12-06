import { createClient, SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null = null;

export interface SupabaseStatus {
  configured: boolean;
  urlSet: boolean;
  serviceKeySet: boolean;
}

export function getSupabaseStatus(): SupabaseStatus {
  const url = process.env.SUPABASE_URL?.trim() ?? '';
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? '';
  return {
    configured: Boolean(url && key),
    urlSet: Boolean(url),
    serviceKeySet: Boolean(key),
  };
}

/**
 * Server-side-only Supabase client using service role key from process.env.
 * Never exposed to client bundles.
 */
export function getServerSupabaseClient(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !key) {
    return null;
  }

  if (!cachedClient) {
    cachedClient = createClient(url, key, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }

  return cachedClient;
}
