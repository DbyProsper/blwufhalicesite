export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || '';
export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

/** "supabase" when the project is configured, otherwise "local" (files in ./.data). */
export const MODE: 'local' | 'supabase' =
  process.env.CONTENT_MODE === 'local' || !SUPABASE_URL || !SUPABASE_KEY ? 'local' : 'supabase';

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');

export const MEDIA_BUCKET = 'media';
