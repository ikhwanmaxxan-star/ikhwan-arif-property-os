import "server-only";
import { PDFDocument, StandardFonts, degrees, rgb, type PDFFont } from "pdf-lib";
import { day } from "./calc";
import type { Settings, Voucher } from "./types";
import { inWords, pv } from "./voucher";

export type PrintVoucher = Omit<Voucher, "slip"> & { project: string; category: string; slip: { bytes: ArrayBuffer; pdf: boolean } | null };
const W = 595.28, H = 841.89, M = 48, INK = rgb(0.09, 0.1, 0.1), DIM = rgb(0.4, 0.42, 0.41), LINE = rgb(0.8, 0.81, 0.8), LAMP = rgb(0.957, 0.725, 0.29), BAD = rgb(0.75, 0.2, 0.15);

/** The built-in PDF fonts only hold Western letters; anything else becomes "?" instead of stopping the file. */
const safe = (font: PDFFont, s: string) => { const known = new Set(font.getCharacterSet()); return [...s.replace(/\s+/g, " ")].map((c) => (known.has(c.codePointAt(0)!) ? c : "?")).join(""); };
function wrap(font: PDFFont, text: string, size: number, width: number) {
  const lines: string[] = []; let line = "";
  for (let word of safe(font, text).split(" ")) {
    while (font.widthOfTextAtSize(word, size) > width) { // one long word, such as an account number without spaces
      let n = word.length; while (font.widthOfTextAtSize(word.slice(0, n), size) > width) n--;
      if (line) { lines.push(line); line = ""; } lines.push(word.slice(0, n)); word = word.slice(n);
    }
    if (line && font.widthOfTextAtSize(`${line} ${word}`, size) > width) { lines.push(line); line = word; } else line = line ? `${line} ${word}` : word;
  }
  return line ? [...lines, line] : lines;
}

/** One A4 page for each voucher, followed by its transfer slip when there is one. */
export async function voucherPdf(list: PrintVoucher[], s: Settings, logo: ArrayBuffer | null, owner: string) {
  const doc = await PDFDocument.create(), regular = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const mark = logo ? await doc.embedPng(logo).catch(() => null) : null;
  doc.setTitle(safe(regular, list.length === 1 ? `Payment voucher ${pv(list[0].no)}` : `Payment voucher, ${s.company}`));
  for (const v of list) {
    const page = doc.addPage([W, H]); let y = H - M;
    const text = (t: string, x: number, at: number, size = 10, font = regular, color = INK) => page.drawText(safe(font, t), { x, y: at, size, font, color });
    const right = (t: string, at: number, size = 10, font = regular, color = INK) => text(t, W - M - [...safe(font, t)].reduce((n, c) => n + font.widthOfTextAtSize(c, size), 0), at, size, font, color); // letter by letter: the page is drawn without kerning
    const rule = (at: number, color = LINE, thickness = 0.8) => page.drawLine({ start: { x: M, y: at }, end: { x: W - M, y: at }, color, thickness });

    let x = M;
    if (mark) { const k = Math.min(64 / mark.width, 52 / mark.height); page.drawImage(mark, { x: M, y: y - mark.height * k, width: mark.width * k, height: mark.height * k }); x = M + mark.width * k + 14; }
    let left = y - 13;
    for (const l of wrap(bold, s.company, 15, 300)) { text(l, x, left, 15, bold); left -= 18; }
    for (const l of [s.ssm && `No. SSM: ${s.ssm}`, s.address, s.phone && `Tel: ${s.phone}`].flatMap((t) => (t ? wrap(regular, t, 9, 300) : []))) { text(l, x, left, 9, regular, DIM); left -= 12; }
    right("PAYMENT VOUCHER", y - 13, 13, bold); right(pv(v.no), y - 32, 13, bold); right(`Tarikh bayaran: ${day(v.paid_on)}`, y - 48, 9, regular, DIM);
    y = Math.min(left, y - 60) - 6; rule(y, LAMP, 2); y -= 26;

    const row = (label: string, value: string | null) => {
      if (!value) return;
      text(label, M, y, 9.5, regular, DIM);
      for (const l of wrap(regular, value, 10.5, W - M * 2 - 140)) { text(l, M + 140, y, 10.5); y -= 14; }
      y -= 7;
    };
    row("Dibayar kepada", v.payee); row("No. SSM / IC", v.payee_id); row("Bank penerima", [v.payee_bank, v.payee_account].filter(Boolean).join(", ") || null);
    row("Cara bayaran", v.method); row("No. rujukan", v.reference);
    if (v.method !== "Tunai") row("Dibayar daripada", [s.company, s.bank_name, s.bank_account].filter(Boolean).join(", "));
    row("Projek", v.project);

    y -= 6; page.drawRectangle({ x: M, y: y - 8, width: W - M * 2, height: 24, color: rgb(0.94, 0.94, 0.93) }); text("Butiran", M + 10, y, 9.5, bold); right("Jumlah (RM)  ", y, 9.5, bold); y -= 28;
    const top = y, ringgit = v.amount.toLocaleString("en-MY", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    for (const l of wrap(regular, v.description, 10.5, 340)) { text(l, M + 10, y, 10.5); y -= 14; }
    text(`Kategori: ${v.category}`, M + 10, y, 9, regular, DIM); y -= 16;
    right(`${ringgit}  `, top, 10.5);
    rule(y); y -= 22; text("Jumlah", M + 10, y, 12, bold); right(`RM${ringgit}  `, y, 12, bold); y -= 12; rule(y); y -= 20;
    for (const l of wrap(regular, inWords(v.amount), 10, W - M * 2 - 20)) { text(l, M + 10, y, 10); y -= 14; }

    y = Math.min(y - 70, 250);
    for (const [k, label, name] of [[0, "Disediakan dan diluluskan oleh", owner], [1, "Diterima oleh", v.payee]] as const) {
      const at = M + k * 262; page.drawLine({ start: { x: at, y }, end: { x: at + 220, y }, color: INK, thickness: 0.8 });
      text(label, at, y - 14, 9, regular, DIM); let ny = y - 28; for (const l of wrap(bold, name, 10, 220).slice(0, 2)) { text(l, at, ny, 10, bold); ny -= 13; } text("Tarikh:", at, ny - 4, 9, regular, DIM);
    }
    const made = new Date(Date.parse(v.created_at) + 288e5).toISOString().slice(0, 10);
    text(`Voucher direkod pada ${day(made)}.${v.slip ? " Bukti bayaran dilampirkan." : ""}`, M, M - 8, 8.5, regular, DIM);
    if (v.voided_at) { page.drawText("BATAL", { x: 150, y: 330, size: 110, font: bold, color: BAD, opacity: 0.22, rotate: degrees(35) }); text(`Dibatalkan: ${v.void_reason}`.slice(0, 110), M, M + 6, 9, bold, BAD); }

    if (!v.slip) continue;
    try {
      if (v.slip.pdf) { const src = await PDFDocument.load(v.slip.bytes); (await doc.copyPages(src, src.getPageIndices())).forEach((p) => doc.addPage(p)); }
      else {
        const img = await doc.embedJpg(v.slip.bytes), p = doc.addPage([W, H]), k = Math.min((W - M * 2) / img.width, (H - M * 2 - 30) / img.height, 1.5);
        p.drawText(`Bukti bayaran ${pv(v.no)}`, { x: M, y: H - M, size: 11, font: bold, color: INK });
        p.drawImage(img, { x: (W - img.width * k) / 2, y: H - M - 20 - img.height * k, width: img.width * k, height: img.height * k });
      }
    } catch (e) {
      console.error("[voucher slip]", v.id, e);
      doc.addPage([W, H]).drawText(`Slip ${pv(v.no)} tak dapat dilampirkan. Buka fail asal dalam app.`, { x: M, y: H - M, size: 11, font: bold, color: BAD });
    }
  }
  return doc.save();
}
