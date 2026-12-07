import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { LoginForm } from '@/components/admin/AuthForms';
import { getAdmin } from '@/lib/auth';
import { MODE, SUPABASE_KEY, SUPABASE_URL } from '@/lib/env';
import { safeNext } from '@/lib/util';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Sign in' };

type Props = { searchParams: Promise<{ next?: string; error?: string }> };

export default async function LoginPage({ searchParams }: Props) {
  const sp = await searchParams;
  const next = safeNext(sp.next);
  const check = await getAdmin();
  if (check.ok) redirect(next);
  return (
    <LoginForm
      mode={MODE}
      next={next}
      url={SUPABASE_URL}
      anonKey={SUPABASE_KEY}
      error={typeof sp.error === 'string' ? sp.error : undefined}
      hasPassword={!!process.env.ADMIN_PASSWORD}
    />
  );
}
