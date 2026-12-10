// What visitors see: the PUBLISHED content, cached and refreshed the moment an admin publishes.

import { unstable_cache } from 'next/cache';
import { MODE } from '../env';
import { seedContent } from '../seed';
import { normalizeContent } from '../util';
import { local } from './local';
import { supabaseAnon } from '../supabase/server';
import type { SiteContent, Submission } from '../types';

export const SITE_TAG = 'site';

async function readPublished(): Promise<SiteContent> {
  if (MODE === 'local') {
    const stored = await local.read('published');
    return normalizeContent(stored?.content ?? seedContent);
  }
  const { data, error } = await supabaseAnon()
    .from('site_content')
    .select('content')
    .eq('stage', 'published')
    .maybeSingle();
  // Throwing keeps a failed read out of the cache; the caller falls back to the seed.
  if (error) throw new Error(`Could not load published content: ${error.message}`);
  return normalizeContent(data?.content ?? seedContent);
}

const cachedPublished = unstable_cache(readPublished, ['site-published', 'content-v2'], {
  tags: [SITE_TAG],
  revalidate: 300,
});

export async function getPublishedContent(): Promise<SiteContent> {
  try {
    return await cachedPublished();
  } catch (err) {
    console.error(err);
    return normalizeContent(seedContent);
  }
}

export async function addSubmission(kind: Submission['kind'], data: Submission['data']) {
  if (MODE === 'local') return local.addSubmission(kind, data);
  const { error } = await supabaseAnon().from('submissions').insert({ kind, data });
  if (error) throw new Error(error.message);
}
