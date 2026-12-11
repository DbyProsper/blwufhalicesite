import { NextResponse } from 'next/server';
import { errorResponse, requireAdmin } from '@/lib/auth';
import { addAdmin, listAdmins, listRoleAdmins, removeAdmin, setRoleAdminAccess, setSuper } from '@/lib/store/admin';

export async function GET(req: Request) {
  const who = await requireAdmin(req);
  if (who instanceof NextResponse) return who;
  try {
    const [admins, roleAdmins] = await Promise.all([listAdmins(), listRoleAdmins().catch(() => [])]);
    return NextResponse.json({ admins, roleAdmins, me: who.email });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function POST(req: Request) {
  const who = await requireAdmin(req);
  if (who instanceof NextResponse) return who;
  const body = (await req.json().catch(() => ({}))) as { email?: string };
  const email = String(body.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: 'Enter a valid email address.' }, { status: 400 });
  try {
    await addAdmin(email, who.email);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err, 400);
  }
}

export async function DELETE(req: Request) {
  const who = await requireAdmin(req);
  if (who instanceof NextResponse) return who;
  const email = (new URL(req.url).searchParams.get('email') || '').toLowerCase();
  if (!email) return NextResponse.json({ error: 'Which admin?' }, { status: 400 });
  if (email === who.email.toLowerCase()) {
    return NextResponse.json({ error: "You can't remove yourself. Ask another admin to do it." }, { status: 400 });
  }
  try {
    await removeAdmin(email);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err, 400);
  }
}


export async function PATCH(req: Request) {
  const who = await requireAdmin(req);
  if (who instanceof NextResponse) return who;
  const body = (await req.json().catch(() => ({}))) as { email?: string; super?: boolean; memberId?: string; access?: boolean };
  if (body.memberId) {
    if (typeof body.access !== 'boolean') return NextResponse.json({ error: 'Give or take away?' }, { status: 400 });
    try {
      await setRoleAdminAccess(String(body.memberId), body.access);
      return NextResponse.json({ ok: true });
    } catch (err) {
      return errorResponse(err, 400);
    }
  }
  const email = String(body.email || '').trim().toLowerCase();
  if (!email || typeof body.super !== 'boolean') return NextResponse.json({ error: 'Which admin?' }, { status: 400 });
  try {
    await setSuper(email, body.super);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err, 400);
  }
}