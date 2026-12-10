'use client';

// Content editors for the leaders shown on the site, the video library and department resources.
// These are part of the draft: they go live when you Publish.

import { useEffect, useState } from 'react';
import type { Leader, Resource, VideoItem } from '@/lib/types';
import { AUDIENCES, leaderFields, newLeader, newResource, newVideo, resourceFields, videoFields } from '@/lib/schemas';
import { cx, formatDate } from '@/lib/util';
import { CollectionEditor } from './fields';
import { ViewHead, type ViewProps } from './views';

const GROUP: Record<Leader['group'], string> = { pastor: 'Pastor', vice: 'Vice coordinator', department: 'Department leader', other: 'Other' };
const CAT: Record<VideoItem['category'], string> = {
  'pastor-chris': 'Pastor Chris',
  service: 'Our services',
  music: 'Music',
  testimony: 'Testimonies',
  other: 'Other',
};

export function LeadersAdminView({ content, update, focus, showInPreview }: ViewProps) {
  const [openId, setOpenId] = useState<string | null>(focus.itemId ?? null);
  useEffect(() => showInPreview('/about'), [showInPreview]);
  return (
    <>
      <ViewHead
        title="Leaders on the website"
        intro="Photos and names on the home page (pastor and vice) and the About page (everyone). When leadership changes, update or hide the card here. To give someone leader tools on the site, use Leaders & departments."
      />
      <CollectionEditor<Leader>
        items={content.leaders}
        onChange={(items) => update((c) => ({ ...c, leaders: items }))}
        fields={leaderFields}
        make={newLeader}
        title={(l) => l.name || 'New leader'}
        subtitle={(l) => [GROUP[l.group], l.title, l.department].filter(Boolean).join(' · ')}
        badge={(l) => (l.hidden ? <span className="a-pill">Hidden</span> : null)}
        addLabel="Add a leader"
        empty="No leaders yet."
        openId={openId}
        setOpenId={setOpenId}
      />
    </>
  );
}

export function LibraryView({ content, update, focus, showInPreview }: ViewProps) {
  const [tab, setTab] = useState(focus.tab === 'resources' ? 'resources' : 'videos');
  const [openId, setOpenId] = useState<string | null>(focus.itemId ?? null);
  useEffect(() => showInPreview(tab === 'videos' ? '/media' : '/'), [showInPreview, tab]);
  const aud = (a: string) => AUDIENCES.find((x) => x.value === a)?.label ?? a;
  return (
    <>
      <ViewHead
        title="Videos & resources"
        intro="Videos show in the Media page’s library (Pastor Chris messages, our services, music). Resources are lessons and links for each department: members see them under My account."
      />
      <div className="a-tabs" role="tablist">
        {[
          ['videos', `Videos (${content.videos.length})`],
          ['resources', `Department resources (${content.resources.length})`],
        ].map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={cx('a-tab', tab === id && 'is-active')} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      {tab === 'videos' ? (
        <CollectionEditor<VideoItem>
          items={content.videos}
          onChange={(items) => update((c) => ({ ...c, videos: items }))}
          fields={videoFields}
          make={newVideo}
          title={(v) => v.title || 'New video'}
          subtitle={(v) => [CAT[v.category], v.speaker, v.date && formatDate(v.date)].filter(Boolean).join(' · ')}
          badge={(v) => (
            <>
              {!v.src && <span className="a-pill">No video yet</span>}
              {v.hidden && <span className="a-pill">Hidden</span>}
            </>
          )}
          addLabel="Add a video"
          empty="No videos yet. Upload one, or paste a YouTube link."
          openId={openId}
          setOpenId={setOpenId}
          addAtTop
        />
      ) : (
        <CollectionEditor<Resource>
          items={content.resources}
          onChange={(items) => update((c) => ({ ...c, resources: items }))}
          fields={resourceFields}
          make={newResource}
          title={(r) => r.title || 'New resource'}
          subtitle={(r) => [aud(r.audience), r.category].filter(Boolean).join(' · ')}
          badge={(r) => (r.hidden ? <span className="a-pill">Hidden</span> : null)}
          addLabel="Add a resource"
          empty="No resources yet."
          openId={openId}
          setOpenId={setOpenId}
        />
      )}
    </>
  );
}
