import type { MetadataRoute } from 'next';
import { getPublishedContent } from '@/lib/store/public';

export default async function manifest(): Promise<MetadataRoute.Manifest> {
  const s = (await getPublishedContent()).settings;
  return {
    name: s.siteName,
    short_name: s.shortName,
    description: s.description,
    start_url: '/',
    display: 'standalone',
    background_color: '#07071A',
    theme_color: '#07071A',
    icons: [{ src: s.logo.src || '/images/blw-campus-crest.jpg', sizes: 'any', type: 'image/jpeg' }],
  };
}
