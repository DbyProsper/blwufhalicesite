// The draft, exactly as it will look once published. Admins only.

import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { PageView } from '@/components/site/blocks';
import { PreviewBar } from '@/components/site/PreviewBar';
import { SiteFrame } from '@/components/site/SiteFrame';
import { getAdmin } from '@/lib/auth';
import { findPage } from '@/lib/render';
import { getDraftInfo } from '@/lib/store/admin';
import { findPlaceholders, todayIn } from '@/lib/util';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Preview',
  robots: { index: false, follow: false },
};

type Props = { params: Promise<{ slug?: string[] }> };

export default async function PreviewPage({ params }: Props) {
  const { slug } = await params;
  const check = await getAdmin();
  if (!check.ok) redirect(`/admin/login?next=${encodeURIComponent(`/preview/${(slug ?? []).join('/')}`)}`);

  const { content } = await getDraftInfo();
  const page = findPage(content, slug);
  const ctx = { content, preview: true, today: todayIn(content.settings.timeZone) };

  return (
    <SiteFrame content={content} preview>
      <div className="page-enter">
        {page ? (
          <PageView page={page} ctx={ctx} />
        ) : (
          <section className="page-header">
            <div className="wrap">
              <h1 className="display display-sm">No page here yet.</h1>
              <p className="lead">There is no page at this address in the draft.</p>
            </div>
          </section>
        )}
      </div>
      <PreviewBar
        placeholders={findPlaceholders(content).length}
        pageTitle={page ? `${page.title}${page.hidden ? ' (hidden page)' : ''}` : 'Not found'}
      />
    </SiteFrame>
  );
}
