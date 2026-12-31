import "server-only";
import { cache } from "react";
import { requireUser } from "./supabase/server";
import { readRules, type Check, type Facts, type Plan } from "./cash";
import type { Company, CompanyFile, Filing } from "./compliance";
import type { Entry } from "./finance";
import type { ReminderData } from "./reminders";
import type { Listing } from "./listing";
import type { Activity, Person, Task, Doc, Expense, Media, Owner, Payslip, Project, SaleMoney, Settings, Staff, Voucher } from "./types";

const must = <T,>(r: { data: unknown; error: { message: string } | null }) => { if (r.error) throw new Error(r.error.message); return r.data as T; };

/** Every row, however many: the database hands over at most 1,000 at a time. */
async function all<T>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>) {
  const out: T[] = [];
  for (;;) { const rows = must<T[]>(await page(out.length, out.length + 999)); out.push(...rows); if (!rows.length) return out; }
}

/** Links to private files, valid for a day. A file that is missing simply has no link. */
async function links(paths: (string | null | undefined)[]) {
  const list = [...new Set(paths.filter((p): p is string => Boolean(p)))], out = new Map<string, string>();
  if (!list.length) return out;
  const { supabase } = await requireUser();
  const { data } = await supabase.storage.from("files").createSignedUrls(list, 86400);
  data?.forEach((d) => { if (d.path && d.signedUrl) out.set(d.path, d.signedUrl); });
  return out;
}

export const getProjects = cache(async () => {
  const { supabase } = await requireUser();
  const list = must<Project[]>(await supabase.from("project_summary").select("*").order("no", { ascending: false }));
  const l = await links(list.map((p) => p.cover_path));
  return list.map((p) => ({ ...p, cover: l.get(p.cover_path ?? "") }));
});

/** The newest lines of the history shown on a page. The Excel file has them all. */
export const HISTORY = 200;
export async function getPeople() {
  const { supabase } = await requireUser();
  return must<Person[]>(await supabase.from("staff").select("id,name,active").order("name"));
}
export async function getProject(id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { supabase } = await requireUser();
  const [p, expenses, m, f, vouchers, sale, cash, tasks, activity, people] = await Promise.all([
    supabase.from("project_summary").select("*").eq("id", id).maybeSingle(),
    all<Expense>((a, b) => supabase.from("expenses").select("*").eq("project_id", id).order("spent_on", { ascending: false }).order("created_at", { ascending: false }).order("id").range(a, b)),
    supabase.from("media").select("*").eq("project_id", id).order("created_at"),
    supabase.from("documents").select("*").eq("project_id", id).order("created_at"),
    all<Voucher>((a, b) => supabase.from("vouchers").select("*").eq("project_id", id).order("no").range(a, b)),
    supabase.from("listings").select("project_id,slug,open,title,price,beds,baths,sqft,about,lang,media").eq("project_id", id).maybeSingle(),
    supabase.from("sale_money").select("*").eq("project_id", id).order("on_date").order("created_at"),
    all<Task>((a, b) => supabase.from("tasks").select("*").eq("project_id", id).order("due_on", { nullsFirst: false }).order("created_at").order("id").range(a, b)),
    supabase.from("activity").select("*").eq("project_id", id).order("at", { ascending: false }).order("id").limit(HISTORY),
    supabase.from("staff").select("id,name,active").order("name"),
  ]);
  const project = must<Project | null>(p), media = must<Media[]>(m), docs = must<Doc[]>(f), money = must<SaleMoney[]>(cash);
  if (!project) return null;
  const l = await links([...expenses.map((x) => x.receipt_path), ...media.map((x) => x.path), ...docs.map((x) => x.path), ...vouchers.map((x) => x.slip_path), ...money.map((x) => x.receipt_path)]);
  return { project, tasks, activity: must<Activity[]>(activity), people: must<Person[]>(people), sale: money.map((x) => ({ ...x, receipt: l.get(x.receipt_path ?? "") })), listing: must<Listing | null>(sale), expenses: expenses.map((x) => ({ ...x, receipt: l.get(x.receipt_path ?? "") })), media: media.map((x) => ({ ...x, src: l.get(x.path ?? "") })), docs: docs.map((x) => ({ ...x, src: l.get(x.path) })), vouchers: vouchers.map((x) => ({ ...x, slip: l.get(x.slip_path ?? "") })) };
}

/** Everything, for the Excel file. */
export async function getRecords() {
  const { supabase } = await requireUser();
  const table = <T,>(name: string) => all<T>((a, b) => supabase.from(name).select("*").order("id").range(a, b));
  const [settings, projects, expenses, owners, media, docs, vouchers, staff, payslips, entries, sale, tasks, activity, filings, papers, reminder, checks, plans] = await Promise.all([getSettings(), table<Project>("project_summary"), table<Expense>("expenses"), table<Owner>("owners"), table<Media>("media"), table<Doc>("documents"), table<Voucher>("vouchers"), table<Staff>("staff"), table<Payslip>("payslips"), table<Entry>("entries"), table<SaleMoney>("sale_money"), table<Task>("tasks"), table<Activity>("activity"), table<Filing>("filings"), table<CompanyFile>("company_files"), getReminderData(), table<Check>("cash_checks"), table<Plan>("cash_plans")]);
  return { checks, plans, company: reminder.company ? { ...reminder.company, filings } : null, papers, tasks, activity: activity.sort((a, b) => a.at.localeCompare(b.at)), sale, entries, settings, projects, expenses, owners: owners.sort((a, b) => a.name.localeCompare(b.name)), media, docs, vouchers, staff, payslips };
}

export async function getStaff() {
  const { supabase } = await requireUser();
  const [staff, payslips] = await Promise.all([all<Staff>((a, b) => supabase.from("staff").select("*").order("active", { ascending: false }).order("name").order("id").range(a, b)), all<Payslip>((a, b) => supabase.from("payslips").select("*").order("month", { ascending: false }).order("no", { ascending: false }).range(a, b))]);
  return staff.map((s) => ({ ...s, slips: payslips.filter((p) => p.staff_id === s.id) }));
}

export async function getEntries() {
  const { supabase } = await requireUser();
  const list = await all<Entry>((a, b) => supabase.from("entries").select("*").order("on_date", { ascending: false }).order("created_at", { ascending: false }).order("id").range(a, b));
  const l = await links(list.map((e) => e.receipt_path));
  return list.map((e) => ({ ...e, receipt: l.get(e.receipt_path ?? "") }));
}

/** Project expenses with only what is needed to compare them with Finance. */
export async function getCosts() {
  const { supabase } = await requireUser();
  return all<Pick<Expense, "id" | "amount" | "spent_on" | "paid_to" | "category" | "project_id" | "refund">>((a, b) => supabase.from("expenses").select("id,amount,spent_on,paid_to,category,project_id,refund").is("voided_at", null).order("id").range(a, b));
}
export async function getReviews() {
  const { supabase } = await requireUser();
  return all<{ a: string; b: string }>((a, b) => supabase.from("duplicate_reviews").select("a,b").order("a").order("b").range(a, b));
}

export async function getPayslips() {
  const { supabase } = await requireUser();
  return all<Payslip>((a, b) => supabase.from("payslips").select("*").order("no").range(a, b));
}

export const getReminderData = cache(async () => {
  const { supabase } = await requireUser();
  return must<ReminderData>(await supabase.rpc("reminder_data"));
});

/** The company's own dates and papers. The calendar facts are the ones the nightly message uses. */
export async function getCompany() {
  const { supabase } = await requireUser();
  const [d, filings, files] = await Promise.all([
    getReminderData(), all<Filing>((a, b) => supabase.from("filings").select("*").order("id").range(a, b)),
    all<CompanyFile>((a, b) => supabase.from("company_files").select("*").order("kind").order("created_at", { ascending: false }).order("id").range(a, b)),
  ]);
  const l = await links([...filings.map((f) => f.receipt_path), ...files.map((f) => f.path)]), base: Company = d.company ?? { incorporated_on: null, from: null, fy_start: 1, cp204: false, wages: [], staff_since: null, filings: [], files: [] };
  return { company: { ...base, filings: filings.map((f) => ({ ...f, receipt: l.get(f.receipt_path ?? "") })) }, files: files.map((f) => ({ ...f, src: l.get(f.path) })) };
}

/** Everything the cash forecast is worked out from. */
export async function getCash(): Promise<Facts> {
  const { supabase } = await requireUser();
  const table = <T,>(name: string, columns: string) => all<T>((a, b) => supabase.from(name).select(columns).order("id").range(a, b));
  const [s, projects, expenses, entries, sale, slips, staff, plans, checks] = await Promise.all([
    getSettings(), table<Project>("project_summary", "*"), all<Facts["expenses"][number]>((a, b) => supabase.from("expenses").select("amount,spent_on,refund,category,project_id,created_at").is("voided_at", null).order("id").range(a, b)),
    table<Facts["entries"][number]>("entries", "*"), table<SaleMoney & { created_at: string }>("sale_money", "project_id,kind,on_date,amount,voided_at,created_at"), table<Payslip>("payslips", "staff_id,name,month,paid_on,net,deductions,employer,voided_at,created_at"), table<Staff>("staff", "id,name,basic,active"), table<Plan>("cash_plans", "*"), table<Check>("cash_checks", "*"),
  ]);
  return { projects, expenses, entries, sale, slips, staff, plans, checks, rules: readRules(s.cash) };
}

export async function getOwners() {
  const { supabase } = await requireUser();
  return must<Owner[]>(await supabase.from("owners").select("id,name,phone,email,notes").order("name"));
}

export const getSettings = cache(async (): Promise<Settings> => {
  const { supabase } = await requireUser();
  const s = must<Settings | null>(await supabase.from("settings").select("company,phone,handle,ssm,address,bank_name,bank_account,logo_path,targets,fy_start,last_backup,cash").maybeSingle()) ?? { company: "Al-Arf Sdn. Bhd.", phone: null, handle: null, ssm: null, address: null, bank_name: null, bank_account: null, logo_path: null, targets: {}, fy_start: 1, last_backup: null, cash: {} };
  return { ...s, logo: (await links([s.logo_path])).get(s.logo_path ?? "") };
});
