import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/env';
import { getPublishedContent } from '@/lib/store/public';

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const content = await getPublishedContent();
  return content.pages
    .filter((p) => !p.hidden)
    .map((p) => ({
      url: `${SITE_URL}${p.slug ? `/${p.slug}` : '/'}`,
      changeFrequency: p.slug === '' || p.slug === 'media' ? 'weekly' : 'monthly',
      priority: p.slug === '' ? 1 : 0.7,
    }));
}
