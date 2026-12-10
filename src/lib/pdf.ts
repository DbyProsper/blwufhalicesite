'use client';

// Branded PDF downloads (BLW UFH Alice): crest, title, generated date, a table, page numbers.
// Built in the browser, so nothing leaves the admin's device.

const NAVY: [number, number, number] = [14, 22, 48];
const GOLD: [number, number, number] = [201, 162, 74];

async function dataUrl(src: string): Promise<string | null> {
  try {
    const res = await fetch(src);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((ok) => {
      const r = new FileReader();
      r.onload = () => ok(String(r.result));
      r.onerror = () => ok(null);
      r.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export type PdfTable = {
  title: string;
  subtitle?: string;
  /** Short facts shown under the title, e.g. [["Total", "42"]]. */
  facts?: [string, string][];
  head: string[];
  rows: (string | number)[][];
  filename: string;
  landscape?: boolean;
  /** Extra tables after the first one. */
  more?: { heading: string; head: string[]; rows: (string | number)[][] }[];
};

export async function downloadPdf(t: PdfTable) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ orientation: t.landscape ? 'landscape' : 'portrait', unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const crest = await dataUrl('/images/blw-campus-crest.jpg');

  // Header band
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, W, 86, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(0, 86, W, 3, 'F');
  if (crest) doc.addImage(crest, 'JPEG', 36, 16, 54, 54);
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text("BLW Campus Ministry · UFH Alice", crest ? 104 : 36, 38);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(220, 205, 160);
  doc.text("Believers' LoveWorld · University of Fort Hare, Alice campus", crest ? 104 : 36, 56);

  // Title
  let y = 122;
  doc.setTextColor(...NAVY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text(t.title, 36, y);
  y += 18;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(90, 96, 115);
  const generated = new Date().toLocaleString('en-ZA', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Africa/Johannesburg' });
  doc.text(`${t.subtitle ? `${t.subtitle} · ` : ''}Generated ${generated}`, 36, y);
  y += 14;

  if (t.facts?.length) {
    y += 8;
    let x = 36;
    for (const [k, v] of t.facts) {
      const w = Math.max(90, doc.getTextWidth(k) + 24);
      doc.setFillColor(246, 242, 230);
      doc.roundedRect(x, y, w, 40, 6, 6, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(14);
      doc.setTextColor(...NAVY);
      doc.text(String(v), x + 10, y + 18);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(90, 96, 115);
      doc.text(k, x + 10, y + 32);
      x += w + 8;
      if (x > W - 130) {
        x = 36;
        y += 48;
      }
    }
    y += 52;
  }

  const style = {
    theme: 'striped' as const,
    headStyles: { fillColor: NAVY, textColor: [255, 255, 255] as [number, number, number], fontStyle: 'bold' as const, fontSize: 9 },
    bodyStyles: { fontSize: 8.8, textColor: [30, 34, 48] as [number, number, number], cellPadding: 5 },
    alternateRowStyles: { fillColor: [248, 246, 240] as [number, number, number] },
    margin: { left: 36, right: 36, bottom: 40 },
  };

  autoTable(doc, { ...style, startY: y, head: [t.head], body: t.rows.length ? t.rows.map((r) => r.map(String)) : [[`Nothing recorded yet.`]] });

  for (const m of t.more ?? []) {
    const last = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...NAVY);
    doc.text(m.heading, 36, last + 28);
    autoTable(doc, { ...style, startY: last + 36, head: [m.head], body: m.rows.length ? m.rows.map((r) => r.map(String)) : [['None.']] });
  }

  // Footer on every page
  const pages = doc.getNumberOfPages();
  const H = doc.internal.pageSize.getHeight();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setDrawColor(...GOLD);
    doc.line(36, H - 30, W - 36, H - 30);
    doc.setFontSize(8);
    doc.setTextColor(120, 124, 140);
    doc.text('BLW UFH Alice · Confidential: church use only (POPIA)', 36, H - 18);
    doc.text(`Page ${i} of ${pages}`, W - 36, H - 18, { align: 'right' });
  }

  doc.save(`${t.filename.replace(/[^\w-]+/g, '-').toLowerCase()}.pdf`);
}

/** CSV for spreadsheets. */
export function downloadCsv(filename: string, head: string[], rows: (string | number)[][]) {
  const esc = (v: string | number) => {
    const s = String(v ?? '');
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [head, ...rows].map((r) => r.map(esc).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `${filename.replace(/[^\w-]+/g, '-').toLowerCase()}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
