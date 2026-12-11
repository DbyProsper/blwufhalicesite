'use client';

// First-visit content ("I'm new here", "Plan your first visit") is only for people we haven't met:
// it disappears once someone has a role, serves in or leads a department, or has attended.

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useMember } from './Member';

export { isNewHereLink } from '@/lib/util';

export function NewOnly({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  const { returning } = useMember();
  return <>{returning ? fallback : children}</>;
}

/** Shown on the "New here?" page itself to someone who is already part of the family. */
export function WelcomeBack() {
  const { member } = useMember();
  if (usePathname() !== '/new-here') return null;
  return (
    <section className="section">
      <div className="wrap">
        <div className="cta-panel">
          <h2 className="h2">Welcome back{member?.first_name ? `, ${member.first_name}` : ''}!</h2>
          <p className="lead">You’re already part of the family, so there’s no need to sign up as a first-time visitor.</p>
          <div className="btn-row center">
            <Link className="btn btn-gold" href="/gatherings">
              <span>See gatherings</span>
            </Link>
            <Link className="btn btn-ghost" href="/account">
              <span>My account</span>
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
