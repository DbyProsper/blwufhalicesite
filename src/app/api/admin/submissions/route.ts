import { NextResponse } from 'next/server';
import { errorResponse, requireAdmin } from '@/lib/auth';
import { deleteSubmission, listSubmissions, setSubmissionHandled } from '@/lib/store/admin';

const csvCell = (v: unknown) => {
  let s = v === undefined || v === null ? '' : String(v);
  // Stop spreadsheet apps from running anything that looks like a formula.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

export async function GET(req: Request) {
  const who = await requireAdmin(req);
  if (who instanceof NextResponse) return who;
  try {
    const list = await listSubmissions();
    if (new URL(req.url).searchParams.get('format') !== 'csv') return NextResponse.json({ submissions: list });
    const keys = Array.from(new Set(list.flatMap((s) => Object.keys(s.data))));
    const rows = [
      ['received', 'form', 'handled', ...keys].map(csvCell).join(','),
      ...list.map((s) => [s.created_at, s.kind, s.handled ? 'yes' : 'no', ...keys.map((k) => s.data[k])].map(csvCell).join(',')),
    ];
    return new Response('﻿' + rows.join('\r\n'), {
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="blw-submissions-${new Date().toISOString().slice(0, 10)}.csv"`,
        'cache-control': 'no-store',
      },
    });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function PATCH(req: Request) {
  const who = await requireAdmin(req);
  if (who instanceof NextResponse) return who;
  const body = (await req.json().catch(() => ({}))) as { id?: string; handled?: boolean };
  if (!body.id) return NextResponse.json({ error: 'Which submission?' }, { status: 400 });
  try {
    await setSubmissionHandled(body.id, !!body.handled);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}

export async function DELETE(req: Request) {
  const who = await requireAdmin(req);
  if (who instanceof NextResponse) return who;
  const id = new URL(req.url).searchParams.get('id');
  if (!id) return NextResponse.json({ error: 'Which submission?' }, { status: 400 });
  try {
    await deleteSubmission(id);
    return NextResponse.json({ ok: true });
  } catch (err) {
    return errorResponse(err);
  }
}
