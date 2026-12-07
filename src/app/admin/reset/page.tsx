import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { ResetForm } from '@/components/admin/AuthForms';
import { MODE, SUPABASE_KEY, SUPABASE_URL } from '@/lib/env';
import { supabaseForRequest } from '@/lib/supabase/server';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'New password' };

export default async function ResetPage() {
  if (MODE !== 'supabase') redirect('/admin/login');
  // The reset link signs the person in first (see /admin/auth/callback).
  const { data } = await (await supabaseForRequest()).auth.getClaims();
  if (!data?.claims) redirect('/admin/login?error=link');
  return <ResetForm url={SUPABASE_URL} anonKey={SUPABASE_KEY} />;
}
