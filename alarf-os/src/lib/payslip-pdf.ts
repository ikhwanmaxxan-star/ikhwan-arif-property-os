import "server-only";
import { PDFDocument, StandardFonts, degrees } from "pdf-lib";
import { day } from "./calc";
import { monthName, ps, type Line } from "./payslip";
import { BAD, DIM, INK, LINE, M, SHADE, W, letterhead, safe, wrap } from "./pdf";
import type { Payslip, Settings } from "./types";
import { inWords } from "./voucher";
import { en } from "./words";

const rm = (n: number) => n.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** One A4 page for each payslip. */
export async function payslipPdf(list: Payslip[], s: Settings, logo: ArrayBuffer | null, signer: { name: string; title: string }) {
  const doc = await PDFDocument.create(), regular = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mark = logo ? await doc.embedPng(logo).catch(() => null) : null;
  doc.setTitle(safe(regular, list.length === 1 ? `Payslip ${list[0].name}, ${monthName(list[0].month)}` : `Payslip ${list[0].name}`));
  for (const p of list) {
    const sheet = letterhead(doc, regular, bold, mark, s, { title: "PAYSLIP", no: monthName(p.month), note: `No. ${ps(p.no)}` }), { page, text, right, rule } = sheet;
    const half = (W - M * 2 - 20) / 2, second = M + half + 20; let y = sheet.y;

    const facts = (x: number, rows: [string, string | null][]) => {
      let at = y;
      for (const [k, v] of rows) { if (!v) continue; text(k, x, at, 9, regular, DIM); for (const l of wrap(regular, v, 10, half - 88)) { text(l, x + 88, at, 10); at -= 13; } at -= 4; }
      return at;
    };
    y = Math.min(
      facts(M, [["Name", p.name], ["IC no.", p.ic], ["Position", p.position], ["Payment date", day(p.paid_on)]]),
      facts(second, [["EPF (KWSP) no.", p.epf_no], ["SOCSO (PERKESO) no.", p.socso_no], ["Income tax no.", p.tax_no], ["Payment method", en(p.method)], ["Paid into", [p.bank, p.account].filter(Boolean).join(", ") || null], ["Reference no.", p.reference]]),
    ) - 12;

    const table = (x: number, from: number, title: string, rows: Line[], none?: string) => {
      page.drawRectangle({ x, y: from - 8, width: half, height: 24, color: SHADE }); text(title, x + 8, from, 9.5, bold); right("RM", from, 9.5, bold, INK, x + half - 8);
      let at = from - 26;
      if (!rows.length && none) { text(none, x + 8, at, 10, regular, DIM); at -= 18; }
      for (const r of rows) { const top = at; for (const l of wrap(regular, en(r.label), 10, half - 100)) { text(l, x + 8, at, 10); at -= 13; } right(rm(r.amount), top, 10, regular, INK, x + half - 8); at -= 5; }
      return at;
    };
    y = Math.min(table(M, y, "Earnings", [...(p.basic ? [{ label: "Basic salary", amount: p.basic }] : []), ...p.earnings]), table(second, y, "Deductions", p.deductions, "No deductions")) - 2;
    for (const [x, label, n] of [[M, "Gross pay", p.gross], [second, "Total deductions", p.deducted]] as const) { rule(y + 8, LINE, 0.8, x, x + half); text(label, x + 8, y - 8, 10, bold); right(rm(n), y - 8, 10, bold, INK, x + half - 8); }
    y -= 48;
    page.drawRectangle({ x: M, y: y - 14, width: W - M * 2, height: 40, color: INK }); page.drawText("Net pay", { x: M + 14, y: y + 1, size: 13, font: bold, color: SHADE }); right(`RM${rm(p.net)}`, y, 16, bold, SHADE, W - M - 14); y -= 32;
    for (const l of wrap(regular, inWords(p.net), 9.5, W - M * 2)) { text(l, M, y, 9.5, regular, DIM); y -= 13; }
    y -= 20;
    if (p.employer.length) {
      text("Employer contributions", M, y, 10, bold); text("Paid by the company, not taken from pay", M + 134, y, 9, regular, DIM); y -= 18;
      for (const r of p.employer) { const top = y; for (const l of wrap(regular, en(r.label), 10, half - 100)) { text(l, M, y, 10); y -= 13; } right(rm(r.amount), top, 10, regular, INK, M + half); y -= 4; }
      y -= 10;
    }
    if (p.notes) { text("Notes", M, y, 9, regular, DIM); for (const l of wrap(regular, p.notes, 10, W - M * 2 - 40)) { text(l, M + 36, y, 10); y -= 13; } }

    y = Math.min(y - 50, 150);
    for (const [x, label, name, role] of [[M, "Approved by", signer.name, signer.title], [second, "Received by", p.name, null]] as const) {
      rule(y, INK, 0.8, x, x + 200); text(label, x, y - 14, 9, regular, DIM); let ny = y - 28; for (const l of wrap(bold, name, 10, 200).slice(0, 2)) { text(l, x, ny, 10, bold); ny -= 13; } if (role) text(role, x, ny, 9.5);
    }
    text(`Recorded on ${day(new Date(Date.parse(p.created_at) + 288e5).toISOString().slice(0, 10))}. Confidential, for the named employee only.`, M, M - 8, 8.5, regular, DIM);
    if (p.voided_at) { page.drawText("CANCELLED", { x: 95, y: 270, size: 78, font: bold, color: BAD, opacity: 0.22, rotate: degrees(35) }); text(`Cancelled: ${p.void_reason}`.slice(0, 110), M, M + 6, 9, bold, BAD); }
  }
  return doc.save();
}
