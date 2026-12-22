import { parseCsv, sheetFromJson, toSheet, type Sheet } from "@/lib/import";
import { isTelegramExport } from "@/lib/telegram-export";

export type Loaded = { file: string; kind: "CSV" | "Excel" | "JSON"; sheets: Sheet[] };
const MAX_BYTES = 10 * 1024 * 1024;

/** Reads a file on the user's own device. The largest sheet comes first. */
export async function readSheets(file: File): Promise<Loaded> {
  if (file.size > MAX_BYTES) throw new Error("The file is over 10 MB. Split it into smaller files.");
  const ext = file.name.toLowerCase().split(".").pop();
  let sheets: Sheet[], kind: Loaded["kind"];
  if (ext === "xlsx") {
    kind = "Excel";
    const { default: readXlsx } = await import("read-excel-file/browser");
    const data = await readXlsx(file).catch(() => { throw new Error("This Excel file could not be opened. If it has a password, remove it and save again."); });
    sheets = data.flatMap((s) => toSheet(s.sheet, s.data) ?? []);
  } else if (ext === "json") {
    const text = await file.text();
    let json: unknown = null;
    try { json = JSON.parse(text); } catch { /* sheetFromJson explains what is wrong */ }
    if (isTelegramExport(json)) throw new Error("This is a Telegram Desktop export. Import it under Telegram Sources instead.");
    kind = "JSON"; sheets = [sheetFromJson(file.name, text)];
  }
  else if (ext === "csv" || ext === "tsv" || ext === "txt") { kind = "CSV"; const s = toSheet(file.name, parseCsv(await file.text())); sheets = s ? [s] : []; }
  else throw new Error(ext === "xls" ? "This is an old Excel format. Open it in Excel and save it as .xlsx." : "Choose an Excel (.xlsx), CSV or JSON file.");
  sheets = sheets.filter((s) => s.rows.length);
  if (!sheets.length) throw new Error("No rows were found in this file.");
  return { file: file.name.slice(0, 200), kind, sheets: sheets.sort((a, b) => b.rows.length - a.rows.length) };
}
