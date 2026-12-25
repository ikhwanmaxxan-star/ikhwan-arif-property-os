import type { NextRequest } from "next/server";
import { getSettings } from "@/lib/data";
import { SIGNER } from "@/lib/company";
import { createClient } from "@/lib/supabase/server";
import type { Voucher } from "@/lib/types";
import { pv } from "@/lib/voucher";
import { voucherPdf } from "@/lib/voucher-pdf";

const UUID = /^[0-9a-f-]{36}$/i;
/** ?id= prints one voucher, ?projek= every voucher of a project. */
export async function GET(request: NextRequest) {
  const q = request.nextUrl.searchParams, id = q.get("id"), project = q.get("projek"), key = id ?? project ?? "";
  if (!UUID.test(key)) return new Response("Voucher not found.", { status: 404 });
  const db = await createClient(), { data: auth } = await db.auth.getUser();
  if (!auth.user) return new Response("Your session has ended. Log in again.", { status: 401 });
  const { data, error } = await db.from("vouchers").select("*, projects(no,name,address), expenses(category)").eq(id ? "id" : "project_id", key).order("no").limit(500);
  if (error) throw new Error(error.message);
  if (!data.length) return new Response("Voucher not found.", { status: 404 });
  const file = async (path: string | null) => { if (!path) return null; const { data: f, error: e } = await db.storage.from("files").download(path); if (e) console.error("[voucher file]", path, e.message); return f ? f.arrayBuffer() : null; };
  const s = await getSettings();
  const list = await Promise.all(data.map(async ({ projects: p, expenses: e, ...v }) => {
    const bytes = await file(v.slip_path);
    return { ...(v as Voucher), project: [`Project ${p.no}, ${p.name}`, p.address].filter(Boolean).join(". "), category: e.category as string, slip: bytes && { bytes, pdf: v.slip_path.endsWith(".pdf") } };
  }));
  const pdf = await voucherPdf(list, s, await file(s.logo_path), SIGNER);
  const name = id ? pv(list[0].no) : `vouchers-project-${data[0].projects.no}`;
  return new Response(new Uint8Array(pdf), { headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${name}.pdf"`, "cache-control": "no-store" } });
}
