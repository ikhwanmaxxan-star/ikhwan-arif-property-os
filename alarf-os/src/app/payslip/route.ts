import type { NextRequest } from "next/server";
import { getSettings } from "@/lib/data";
import { SIGNER } from "@/lib/company";
import { ps } from "@/lib/payslip";
import { payslipPdf } from "@/lib/payslip-pdf";
import { createClient } from "@/lib/supabase/server";
import type { Payslip } from "@/lib/types";

const UUID = /^[0-9a-f-]{36}$/i;
/** ?id= prints one payslip, ?staf= every payslip of one person that still stands. */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams, id = q.get("id"), key = id ?? q.get("staf") ?? "";
  if (!UUID.test(key)) return new Response("Payslip tak dijumpai.", { status: 404 });
  const db = await createClient(), { data: auth } = await db.auth.getUser();
  if (!auth.user) return new Response("Sesi dah tamat. Log masuk semula.", { status: 401 });
  const from = db.from("payslips").select("*"), { data, error } = await (id ? from.eq("id", key) : from.eq("staff_id", key).is("voided_at", null)).order("month").limit(500);
  if (error) throw new Error(error.message);
  if (!data.length) return new Response("Payslip tak dijumpai.", { status: 404 });
  const s = await getSettings(); let logo: ArrayBuffer | null = null;
  if (s.logo_path) { const { data: f, error: e } = await db.storage.from("files").download(s.logo_path); if (e) console.error("[payslip logo]", e.message); else logo = await f.arrayBuffer(); }
  const pdf = await payslipPdf(data as Payslip[], s, logo, SIGNER), name = `payslip-${data[0].name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "staf"}${id ? `-${data[0].month.slice(0, 7)}-${ps(data[0].no)}` : ""}`;
  return new Response(new Uint8Array(pdf), { headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${name}.pdf"`, "cache-control": "no-store" } });
}
