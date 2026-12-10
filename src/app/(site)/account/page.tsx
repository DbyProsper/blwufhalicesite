import type { Metadata } from 'next';
import { AccountApp } from '@/components/site/Account';
import { MODE } from '@/lib/env';
import { publicView } from '@/lib/render';
import { getPublishedContent } from '@/lib/store/public';
import { sortByWeek } from '@/lib/schedule';

export const revalidate = 300;
export const metadata: Metadata = { title: 'My account', robots: { index: false } };

export default async function AccountPage() {
  const content = publicView(await getPublishedContent());
  const s = content.settings;
  return (
    <section className="section acct-section">
      <div className="wrap">
        <AccountApp
          enabled={MODE === 'supabase' && s.members.enabled}
          consentText={s.members.consentText || s.forms.consentText}
          welcomeText={s.members.welcomeText}
          gatherings={sortByWeek(content.gatherings.filter((g) => !g.hidden))}
          events={content.events.filter((e) => !e.hidden)}
          resources={content.resources}
          siteName={s.siteName}
        />
      </div>
    </section>
  );
}
