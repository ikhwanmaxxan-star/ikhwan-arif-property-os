import writeExcelFile from "write-excel-file/universal-single-thread";
import { today } from "@/lib/calc";
import { getRecords } from "@/lib/data";
import { workbook } from "@/lib/excel";
import { createClient } from "@/lib/supabase/server";

/** The whole record as one Excel file, for the signed-in owner only. */
export async function GET() {
  const { data } = await (await createClient()).auth.getUser();
  if (!data.user) return new Response("Your session has ended.", { status: 401 });
  const on = today(), file = await writeExcelFile(workbook({ ...(await getRecords()), on })).toArrayBuffer();
  return new Response(file, { headers: { "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "content-disposition": `attachment; filename="al-arf-records-${on}.xlsx"`, "cache-control": "no-store" } });
}
