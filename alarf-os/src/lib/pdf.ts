import "server-only";
import { rgb, type PDFDocument, type PDFFont, type PDFImage } from "pdf-lib";
import type { Settings } from "./types";

export const W = 595.28, H = 841.89, M = 48, INK = rgb(0.09, 0.1, 0.1), DIM = rgb(0.4, 0.42, 0.41), LINE = rgb(0.8, 0.81, 0.8), LAMP = rgb(0.957, 0.725, 0.29), BAD = rgb(0.75, 0.2, 0.15), SHADE = rgb(0.94, 0.94, 0.93);
/** The built-in PDF fonts only hold Western letters; anything else becomes "?" instead of stopping the file. */
export const safe = (font: PDFFont, s: string) => { const known = new Set(font.getCharacterSet()); return [...s.replace(/\s+/g, " ")].map((c) => (known.has(c.codePointAt(0)!) ? c : "?")).join(""); };
export function wrap(font: PDFFont, text: string, size: number, width: number) {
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

/** A new A4 page with the company letterhead. Returns the drawing helpers and where the body starts. */
export function letterhead(doc: PDFDocument, regular: PDFFont, bold: PDFFont, mark: PDFImage | null, s: Settings, head: { title: string; no: string; note: string }) {
  const page = doc.addPage([W, H]), y = H - M;
  const text = (t: string, x: number, at: number, size = 10, font = regular, color = INK) => page.drawText(safe(font, t), { x, y: at, size, font, color });
  const right = (t: string, at: number, size = 10, font = regular, color = INK, edge = W - M) => text(t, edge - [...safe(font, t)].reduce((n, c) => n + font.widthOfTextAtSize(c, size), 0), at, size, font, color); // letter by letter: the page is drawn without kerning
  const rule = (at: number, color = LINE, thickness = 0.8, from = M, to = W - M) => page.drawLine({ start: { x: from, y: at }, end: { x: to, y: at }, color, thickness });
  let x = M, foot = y;
  if (mark) { const k = Math.min(110 / mark.width, 74 / mark.height); page.drawImage(mark, { x: M, y: y - mark.height * k, width: mark.width * k, height: mark.height * k }); x = M + mark.width * k + 16; foot = y - mark.height * k - 6; }
  let left = y - 13;
  for (const l of wrap(bold, s.company, 15, 250)) { text(l, x, left, 15, bold); left -= 18; }
  for (const l of [s.ssm && `No. SSM: ${s.ssm}`, s.address, s.phone && `Tel: ${s.phone}`].flatMap((t) => (t ? wrap(regular, t, 9, 250) : []))) { text(l, x, left, 9, regular, DIM); left -= 12; }
  right(head.title, y - 13, 13, bold); right(head.no, y - 32, 13, bold); right(head.note, y - 48, 9, regular, DIM);
  const end = Math.min(left, y - 60, foot) - 6; rule(end, LAMP, 2);
  return { page, text, right, rule, y: end - 26 };
}
