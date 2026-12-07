'use client';

import { createBrowserClient } from '@supabase/ssr';

let client: ReturnType<typeof createBrowserClient> | null = null;

export function supabaseBrowser(url: string, key: string) {
  if (!client) client = createBrowserClient(url, key);
  return client;
}
