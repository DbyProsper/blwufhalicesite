import type { Metadata } from 'next';
import { SiteFrame } from '@/components/site/SiteFrame';
import { publicView, siteMetadata } from '@/lib/render';
import { getPublishedContent } from '@/lib/store/public';

export async function generateMetadata(): Promise<Metadata> {
  return siteMetadata(publicView(await getPublishedContent()));
}

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const content = publicView(await getPublishedContent());
  return (
    <SiteFrame content={content} preview={false}>
      {children}
    </SiteFrame>
  );
}
