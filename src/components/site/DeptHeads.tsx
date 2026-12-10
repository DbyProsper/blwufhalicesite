'use client';

// Department heads come from the church register (admins choose them), so the Ministries and
// About pages always show the current head, with their photo, and send join requests to them.

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { deptName, errText, fullName, sb, type DeptKey } from '@/lib/members';
import { focusStyle, whatsappLink } from '@/lib/util';
import { Icon } from './icons';
import { SiteModal } from './Church';
import { useMember } from './Member';
import { useDeptHeads } from './DeptPosts';

/** On a ministry card: who heads it, and ways to ask to join (in the app or on WhatsApp). */
export function MinistryJoin({ dept, team, fallbackLink }: { dept: string; team: string; fallbackLink: string }) {
  const heads = useDeptHeads();
  const { enabled, userId, member, ledDept, myDept, pendingDept } = useMember();
  const [open, setOpen] = useState(false);
  const [msg, setMsg] = useState('');
  const [state, setState] = useState<'idle' | 'busy' | 'sent'>('idle');
  const [error, setError] = useState('');
  const head = heads.find((h) => h.dept === dept);
  const wa = head?.whatsapp ? whatsappLink(head.whatsapp, `Hi ${head.first_name}! I'd like to join the ${head.dept_name}.`) : fallbackLink;
  const inApp = enabled && !!dept;

  let status = '';
  if (ledDept === dept) status = 'You head this department';
  else if (myDept === dept) status = 'You are in this department';
  else if (pendingDept === dept || state === 'sent') status = 'Request sent: waiting for the head';

  return (
    <div className="ministry-join">
      {head && (
        <span className="ministry-head">
          <span className="head-avatar">
            {head.photo ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={head.photo} alt="" loading="lazy" style={focusStyle(head.photo)} />
            ) : (
              head.first_name.slice(0, 1)
            )}
          </span>
          <span>
            <small>Head</small>
            <b>{fullName(head)}</b>
          </span>
        </span>
      )}
      <div className="ministry-actions">
        {status ? (
          <span className="tag">{status}</span>
        ) : (
          <>
            {inApp &&
              (ledDept ? null : (
                <button
                  type="button"
                  className="chip-link"
                  onClick={() => {
                    if (!userId) return window.location.assign('/account?tab=dept');
                    if (!member) return window.location.assign('/account');
                    setError('');
                    setOpen(true);
                  }}
                >
                  <Icon name="users" size={15} /> Ask to join
                </button>
              ))}
            {wa && (
              <a className="chip-link" href={wa} target="_blank" rel="noopener noreferrer">
                <Icon name="whatsapp" size={15} /> {inApp ? 'WhatsApp the head' : 'I want to join'}
              </a>
            )}
          </>
        )}
      </div>
      {open && (
        <SiteModal title={`Join the ${deptName(dept) || team}`} onClose={() => setOpen(false)}>
          <form
            className="form"
            onSubmit={async (e) => {
              e.preventDefault();
              setState('busy');
              setError('');
              const { error: err } = (await sb()?.rpc('request_join', { p_dept: dept, p_message: msg })) ?? {};
              if (err) {
                setState('idle');
                return setError(errText(err));
              }
              setState('sent');
              setOpen(false);
            }}
          >
            <p className="muted">
              Sending as <b>{member ? fullName(member) : ''}</b>. {head ? `${head.first_name} sees your name and number, approves you and gets in touch.` : 'The head sees your name and number and gets in touch.'}
            </p>
            <label className="field field-wide">
              <span className="field-label">A note for the head (optional)</span>
              <textarea rows={3} maxLength={600} value={msg} onChange={(e) => setMsg(e.target.value)} />
            </label>
            {error && <p className="form-error">{error}</p>}
            <div className="form-foot">
              <button className="btn btn-gold" disabled={state === 'busy'}>
                <span>{state === 'busy' ? 'Sending…' : 'Send request'}</span>
              </button>
              <Link href="/account?tab=dept" className="btn btn-text btn-sm">
                My departments
              </Link>
            </div>
          </form>
        </SiteModal>
      )}
    </div>
  );
}

/** About page: the heads from the register; falls back to the leaders typed in the admin. */
export function DeptHeadsGrid({ fallback }: { fallback: ReactNode }) {
  const heads = useDeptHeads();
  if (!heads.length) return <>{fallback}</>;
  return (
    <>
      <h3 className="leaders-sub">
        Department heads
      </h3>
      <div className="leaders-grid">
        {heads.map((h) => {
          const wa = h.whatsapp ? whatsappLink(h.whatsapp, `Hi ${h.first_name}!`) : '';
          return (
            <figure key={h.dept} className="leader leader-sm is-in">
              <span className="leader-photo">
                {h.photo ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={h.photo} alt={fullName(h)} loading="lazy" style={focusStyle(h.photo)} />
                ) : (
                  <span className="leader-initial" aria-hidden="true">
                    {h.first_name.slice(0, 1)}
                  </span>
                )}
              </span>
              <figcaption>
                <small>{h.dept_name} head</small>
                <b>{fullName(h)}</b>
                {wa && (
                  <a className="chip-link" href={wa} target="_blank" rel="noopener noreferrer">
                    <Icon name="whatsapp" size={14} /> Message
                  </a>
                )}
              </figcaption>
            </figure>
          );
        })}
      </div>
    </>
  );
}

export type { DeptKey };
