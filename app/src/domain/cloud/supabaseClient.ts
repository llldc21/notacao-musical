import { createClient, type SupabaseClient } from '@supabase/supabase-js';

/**
 * Cliente único do Supabase. A publishable key é pública por desenho; a
 * service_role nunca entra no cliente. Nada aqui é registrado em log.
 */

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as
  | string
  | undefined;

let client: SupabaseClient | null = null;

export function isCloudConfigured(): boolean {
  return Boolean(url && publishableKey);
}

export function getSupabaseClient(): SupabaseClient | null {
  if (!url || !publishableKey) return null;
  if (!client) {
    client = createClient(url, publishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        // PKCE evita o conflito entre os tokens no hash do magic link e o
        // HashRouter do app.
        flowType: 'pkce',
      },
    });
  }
  return client;
}

/**
 * URL de retorno do magic link (raiz do app, sem o hash do router).
 * Usa o diretório atual do pathname, não BASE_URL: no build ele é relativo
 * ('./') e apontaria para a raiz do domínio, fora da subpasta do Pages.
 */
export function authRedirectUrl(): string {
  const { origin, pathname } = window.location;
  const dir = pathname.slice(0, pathname.lastIndexOf('/') + 1) || '/';
  return new URL(dir, origin).href;
}
