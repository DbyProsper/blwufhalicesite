import { redirect } from 'next/navigation';
import { AdminApp } from '@/components/admin/AdminApp';
import { NotAdmin } from '@/components/admin/AuthForms';
import { getAdmin } from '@/lib/auth';
import { MODE, SUPABASE_KEY, SUPABASE_URL } from '@/lib/env';
import { getDraftInfo } from '@/lib/store/admin';

export const dynamic = 'force-dynamic';

export default async function AdminPage() {
  const check = await getAdmin();
  if (!check.ok) {
    if (check.reason === 'signed-out') redirect('/admin/login');
    return <NotAdmin email={check.email ?? ''} url={SUPABASE_URL} anonKey={SUPABASE_KEY} />;
  }
  const initial = await getDraftInfo();
  return <AdminApp initial={initial} mode={MODE} email={check.email} supabaseUrl={SUPABASE_URL} supabaseKey={SUPABASE_KEY} />;
}
