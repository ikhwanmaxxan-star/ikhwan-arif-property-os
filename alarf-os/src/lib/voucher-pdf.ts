import "server-only";
import { PDFDocument, StandardFonts, degrees } from "pdf-lib";
import { day } from "./calc";
import { BAD, DIM, H, INK, M, SHADE, W, letterhead, safe, wrap } from "./pdf";
import type { Settings, Voucher } from "./types";
import { inWords, pv } from "./voucher";
import { en } from "./words";

export type PrintVoucher = Omit<Voucher, "slip"> & { project: string; category: string; slip: { bytes: ArrayBuffer; pdf: boolean } | null };

/** One A4 page for each voucher, followed by its transfer slip when there is one. */
export async function voucherPdf(list: PrintVoucher[], s: Settings, logo: ArrayBuffer | null, signer: { name: string; title: string }) {
  const doc = await PDFDocument.create(), regular = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mark = logo ? await doc.embedPng(logo).catch(() => null) : null;
  doc.setTitle(safe(regular, list.length === 1 ? `Payment voucher ${pv(list[0].no)}` : `Payment voucher, ${s.company}`));
  for (const v of list) {
    const sheet = letterhead(doc, regular, bold, mark, s, { title: "PAYMENT VOUCHER", no: pv(v.no), note: `Payment date: ${day(v.paid_on)}` }), { page, text, right, rule } = sheet; let y = sheet.y;

    const row = (label: string, value: string | null) => {
      if (!value) return;
      text(label, M, y, 9.5, regular, DIM);
      for (const l of wrap(regular, value, 10.5, W - M * 2 - 140)) { text(l, M + 140, y, 10.5); y -= 14; }
      y -= 7;
    };
    row("Paid to", v.payee); row("SSM / IC no.", v.payee_id); row("Payee bank", [v.payee_bank, v.payee_account].filter(Boolean).join(", ") || null);
    row("Payment method", en(v.method)); row("Reference no.", v.reference);
    if (v.method !== "Tunai") row("Paid from", [s.company, s.bank_name, s.bank_account].filter(Boolean).join(", "));
    row("Project", v.project);

    y -= 6; page.drawRectangle({ x: M, y: y - 8, width: W - M * 2, height: 24, color: SHADE }); text("Item", M + 10, y, 9.5, bold); right("Amount (RM)  ", y, 9.5, bold); y -= 28;
    const top = y, ringgit = v.amount.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    for (const l of wrap(regular, en(v.description), 10.5, 340)) { text(l, M + 10, y, 10.5); y -= 14; }
    text(`Category: ${en(v.category)}`, M + 10, y, 9, regular, DIM); y -= 16;
    right(`${ringgit}  `, top, 10.5);
    rule(y); y -= 22; text("Amount", M + 10, y, 12, bold); right(`RM${ringgit}  `, y, 12, bold); y -= 12; rule(y); y -= 20;
    for (const l of wrap(regular, inWords(v.amount), 10, W - M * 2 - 20)) { text(l, M + 10, y, 10); y -= 14; }

    y = Math.min(y - 70, 250);
    for (const [k, label, name, role] of [[0, "Prepared and approved by", signer.name, signer.title], [1, "Received by", v.payee, null]] as const) {
      const at = M + k * 262; page.drawLine({ start: { x: at, y }, end: { x: at + 220, y }, color: INK, thickness: 0.8 });
      text(label, at, y - 14, 9, regular, DIM); let ny = y - 28; for (const l of wrap(bold, name, 10, 220).slice(0, 2)) { text(l, at, ny, 10, bold); ny -= 13; } if (role) { text(role, at, ny, 9.5); ny -= 13; } text("Date:", at, ny - 4, 9, regular, DIM);
    }
    const made = new Date(Date.parse(v.created_at) + 288e5).toISOString().slice(0, 10);
    text(`Voucher recorded on ${day(made)}.${v.slip ? " Proof of payment attached." : ""}`, M, M - 8, 8.5, regular, DIM);
    if (v.voided_at) { page.drawText("CANCELLED", { x: 95, y: 270, size: 78, font: bold, color: BAD, opacity: 0.22, rotate: degrees(35) }); text(`Cancelled: ${v.void_reason}`.slice(0, 110), M, M + 6, 9, bold, BAD); }

    if (!v.slip) continue;
    try {
      if (v.slip.pdf) { const src = await PDFDocument.load(v.slip.bytes); (await doc.copyPages(src, src.getPageIndices())).forEach((p) => doc.addPage(p)); }
      else {
        const img = await doc.embedJpg(v.slip.bytes), p = doc.addPage([W, H]), k = Math.min((W - M * 2) / img.width, (H - M * 2 - 30) / img.height, 1.5);
        p.drawText(`Proof of payment ${pv(v.no)}`, { x: M, y: H - M, size: 11, font: bold, color: INK });
        p.drawImage(img, { x: (W - img.width * k) / 2, y: H - M - 20 - img.height * k, width: img.width * k, height: img.height * k });
      }
    } catch (e) {
      console.error("[voucher slip]", v.id, e);
      doc.addPage([W, H]).drawText(`Slip ${pv(v.no)} could not be attached. Open the original file in the app.`, { x: M, y: H - M, size: 11, font: bold, color: BAD });
    }
  }
  return doc.save();
}
