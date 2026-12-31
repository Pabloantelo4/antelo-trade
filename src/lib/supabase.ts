import { createClient, SupabaseClient } from "@supabase/supabase-js";

function readEnv(value: string | undefined): string {
  return (value || "").trim();
}

export function getSupabaseConfig() {
  const url = readEnv(process.env.NEXT_PUBLIC_SUPABASE_URL);
  const anonKey = readEnv(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const serviceRoleKey = readEnv(process.env.SUPABASE_SERVICE_ROLE_KEY);

  return {
    url,
    anonKey,
    serviceRoleKey,
    hasReadConfig: Boolean(url && (anonKey || serviceRoleKey)),
    hasAdminConfig: Boolean(url && serviceRoleKey),
  };
}

export function isSupabaseReadConfigured(): boolean {
  return getSupabaseConfig().hasReadConfig;
}

export function isSupabaseAdminConfigured(): boolean {
  return getSupabaseConfig().hasAdminConfig;
}

// Fetch sin caché de Next.js 14 para que PostgREST siempre devuelva datos reales en vivo
const noStoreFetch: typeof fetch = (input, init) =>
  fetch(input, {
    ...init,
    cache: "no-store",
  });

let cachedPublicClient: { keySignature: string; client: SupabaseClient } | null =
  null;
let cachedAdminClient: { keySignature: string; client: SupabaseClient } | null =
  null;

/**
 * Cliente público compatible con claves nuevas `sb_publishable_...` y JWT clásicas.
 */
export function getSupabaseClient(): SupabaseClient | null {
  const { url, anonKey, serviceRoleKey, hasReadConfig } = getSupabaseConfig();
  if (!hasReadConfig) return null;

  const activeKey = anonKey || serviceRoleKey;
  const sig = `${url}::${activeKey.slice(0, 18)}::${activeKey.length}`;

  if (!cachedPublicClient || cachedPublicClient.keySignature !== sig) {
    cachedPublicClient = {
      keySignature: sig,
      client: createClient(url, activeKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
        global: {
          fetch: noStoreFetch,
        },
      }),
    };
  }

  return cachedPublicClient.client;
}

/**
 * Cliente administrador compatible con claves nuevas `sb_secret_...` y service_role JWT.
 */
export function getSupabaseAdminClient(): SupabaseClient | null {
  const { url, serviceRoleKey, hasAdminConfig } = getSupabaseConfig();
  if (!hasAdminConfig) return null;

  const sig = `${url}::${serviceRoleKey.slice(0, 18)}::${serviceRoleKey.length}`;

  if (!cachedAdminClient || cachedAdminClient.keySignature !== sig) {
    cachedAdminClient = {
      keySignature: sig,
      client: createClient(url, serviceRoleKey, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
        global: {
          fetch: noStoreFetch,
        },
      }),
    };
  }

  return cachedAdminClient.client;
}
