import { strToU8, zipSync } from "fflate";
import { toLocalInput } from "../format.ts";
import type { OwnerLead } from "./owner-leads";

// Inline string cells preserve +60 and leading zeroes. No untrusted text is a formula.
const xml = (v: string) => v.replace(/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, "")
  .replace(/_x([\da-f]{4})_/gi, "_x005F_x$1_").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const ns = "http://schemas.openxmlformats.org/";
const office = ns + "officeDocument/2006/relationships";
const sheet = ns + "spreadsheetml/2006/main";
const rel = (kind: string, target: string) => strToU8(
  `<Relationships xmlns="${ns}package/2006/relationships"><Relationship Id="rId1" Type="${office}/${kind}" Target="${target}"/></Relationships>`);
const timestamp = (v: string | null) => toLocalInput(v).replace("T", " ");

export function ownerWorkbook(rows: OwnerLead[]) {
  const data = [
    ["Name", "Phone", "Area / notes", "Source", "Stage", "Received (MYT)", "Follow-up (MYT)", "Opted out", "Declared role", "Selling timeline", "Priority", "Ad link"],
    ...rows.map(r => [r.name, r.phone, r.area, r.source, r.stage, timestamp(r.created), timestamp(r.due), r.optedOut ? "Yes" : "No", r.role, r.timeline, r.priority, r.creative]),
  ];
  const cols = [27, 21, 48, 16, 24, 23, 23, 14, 25, 25, 14, 16].map((width, i) =>
    `<col min="${i + 1}" max="${i + 1}" width="${width}" customWidth="1"/>`).join("");
  const body = data.map((values, i) => `<row r="${i + 1}">${values.map((value, j) =>
    `<c r="${String.fromCharCode(65 + j)}${i + 1}" t="inlineStr"><is><t xml:space="preserve">${xml(value)}</t></is></c>`).join("")}</row>`).join("");
  const prefix = "application/vnd.openxmlformats-officedocument.spreadsheetml.";
  return zipSync({
    "[Content_Types].xml": strToU8(`<Types xmlns="${ns}package/2006/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Override PartName="/xl/workbook.xml" ContentType="${prefix}sheet.main+xml"/>
      <Override PartName="/xl/worksheets/sheet1.xml" ContentType="${prefix}worksheet+xml"/></Types>`),
    "_rels/.rels": rel("officeDocument", "xl/workbook.xml"),
    "xl/workbook.xml": strToU8(`<workbook xmlns="${sheet}" xmlns:r="${office}"><sheets><sheet name="Owner Leads" sheetId="1" r:id="rId1"/></sheets></workbook>`),
    "xl/_rels/workbook.xml.rels": rel("worksheet", "worksheets/sheet1.xml"),
    "xl/worksheets/sheet1.xml": strToU8(`<worksheet xmlns="${sheet}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${body}</sheetData><autoFilter ref="A1:L${data.length}"/></worksheet>`),
  });
}
