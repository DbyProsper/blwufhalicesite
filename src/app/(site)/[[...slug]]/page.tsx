import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { PageView } from '@/components/site/blocks';
import { findPage, jsonLd, pageMetadata, publicView } from '@/lib/render';
import { getPublishedContent } from '@/lib/store/public';
import { todayIn } from '@/lib/util';

export const revalidate = 300;

type Props = { params: Promise<{ slug?: string[] }> };

// Build every published page ahead of time; pages added later are built on their first visit.
// Publishing refreshes them all straight away.
export async function generateStaticParams() {
  const content = await getPublishedContent();
  return content.pages.filter((p) => !p.hidden).map((p) => ({ slug: p.slug ? p.slug.split('/') : [] }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const content = publicView(await getPublishedContent());
  const page = findPage(content, slug);
  if (!page || page.hidden) return {};
  return pageMetadata(content, page);
}

export default async function SitePage({ params }: Props) {
  const { slug } = await params;
  const content = publicView(await getPublishedContent());
  const page = findPage(content, slug);
  if (!page || page.hidden) notFound();
  return (
    <>
      <PageView page={page} ctx={{ content, preview: false, today: todayIn(content.settings.timeZone) }} />
      {page.slug === '' && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(content) }} />}
    </>
  );
}
