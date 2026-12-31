// Rehearses undoing cash flow, the company calendar and Phases 02 and 01 on the LOCAL database, with data in it: undo 19, 18, 17, 16 and 15, check nothing was lost, apply them again. Run it last.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
const DB = "postgresql://postgres:postgres@127.0.0.1:54322/postgres", psql = (...a) => execFileSync("psql", [DB, "-X", "-q", "-v", "ON_ERROR_STOP=1", "-At", ...a], { stdio: ["ignore", "pipe", "pipe"] }).toString().trim(), sql = (q) => psql("-c", q);
// OLD_SCHEMA=file also compares the undone structure with a dump taken at migration 20261229000014.
const NEW = ["20261230000015_full_backup", "20261230000016_financial_engine", "20261231000017_property_360", "20261231000018_company", "20261231000019_cash_flow"], schema = () => execFileSync("docker", ["exec", "supabase_db_alarf-os", "pg_dump", "-U", "postgres", "--schema=public", "--schema=private", "-s", "postgres"], { maxBuffer: 5e7 }).toString().replace(/^\\(un)?restrict .*$/gm, "");
const N = (t, w = "true") => Number(sql(`select count(*) from public.${t} where ${w}`)), full = schema();
if (!N("expenses", "voided_at is not null") || !N("sale_money")) sql(`insert into auth.users (id, email) select gen_random_uuid(), 'undur@example.com' where not exists (select 1 from auth.users);
  insert into public.projects (user_id, name, status, deal_price, sale_price, deal_date, sold_date) select id, 'Undur', 'Terjual', 100, 300, '2026-01-01', '2026-02-01' from auth.users limit 1;
  insert into public.expenses (user_id, project_id, spent_on, category, amount, refund) select user_id, id, '2026-01-02', 'Renovasi', n, n = 3 from public.projects, generate_series(1, 4) n where name = 'Undur';
  insert into public.sale_money (user_id, project_id, kind, on_date, amount) select user_id, id, 'in', '2026-02-02', 50 from public.projects where name = 'Undur';
  update public.expenses set voided_at = now(), void_reason = 'x' where amount = 4 and category = 'Renovasi'; update public.projects set archived_at = now() where name = 'Undur'`);
const was = { projects: N("projects"), live: N("expenses", "voided_at is null and not refund"), entries: N("entries", "voided_at is null"), payslips: N("payslips"), dead: N("expenses", "voided_at is not null or refund"), sale: N("sale_money"), vouchers: N("vouchers"), tasks: N("tasks"), activity: N("activity"), filings: N("filings"), papers: N("company_files"), director: N("entries", "account = 'Director'"), checks: N("cash_checks"), plans: N("cash_plans") };
assert.ok(was.dead > 0 && was.sale > 0, "needs data from the other tests");
for (const f of [...NEW].reverse()) psql("-f", `supabase/rollback/${f}.sql`);
assert.deepEqual([N("projects"), N("expenses"), N("entries"), N("payslips")], [was.projects, was.live, was.entries, was.payslips]);
assert.equal(Number(sql("select (select count(*) from phase01_kept.expenses) || '' ")), was.dead); assert.equal(Number(sql("select count(*) from phase01_kept.sale_money")), was.sale); assert.equal(N("vouchers") + Number(sql("select count(*) from phase01_kept.vouchers")), was.vouchers);
assert.deepEqual(sql("select (select count(*) from phase02_kept.tasks) || ' ' || (select count(*) from phase02_kept.activity)"), `${was.tasks} ${was.activity}`);
assert.equal(sql("select (select count(*) from cash_kept.cash_checks) || ' ' || (select count(*) from cash_kept.cash_plans)"), `${was.checks} ${was.plans}`);
assert.equal(sql("select (select count(*) from company_kept.filings) || ' ' || (select count(*) from company_kept.company_files) || ' ' || (select count(*) from company_kept.entries)"), `${was.filings} ${was.papers} ${was.director}`); assert.equal(N("entries", "account = 'Director'").toString(), "0");
console.log("ok   undone: every live record stayed, and the ones the older app cannot read are kept aside");
if (process.env.OLD_SCHEMA) { const { readFileSync } = await import("node:fs"), lines = (s) => s.split("\n").filter((l) => l.trim() && !l.startsWith("--")).sort(); assert.deepEqual(lines(schema()), lines(readFileSync(process.env.OLD_SCHEMA, "utf8").replace(/^\\(un)?restrict .*$/gm, ""))); console.log("ok   the structure is the one from before Phase 01"); }
for (const f of NEW) psql("-1", "-f", `supabase/migrations/${f}.sql`);
sql("drop schema phase01_kept cascade; drop schema phase02_kept cascade; drop schema company_kept cascade; drop schema cash_kept cascade"); assert.equal(schema(), full); console.log("ok   applied again, with an identical structure\nRollback good.");
