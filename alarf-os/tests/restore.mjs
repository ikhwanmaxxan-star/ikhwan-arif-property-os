// Rehearses a full recovery on the LOCAL database only: makes a backup in the browser, wipes the database, restores into a new account and compares.
//   Run after tests/e2e.mjs, with the app still up:  APP_URL=http://localhost:3100 node tests/restore.mjs
import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";

const APP = process.env.APP_URL ?? "http://localhost:3100", API = "http://127.0.0.1:54321", DB = "postgresql://postgres:postgres@127.0.0.1:54322/postgres";
if (!/localhost|127\.0\.0\.1/.test(APP)) throw new Error("Refusing to wipe a database that is not local.");
const KEY = readFileSync(new URL("../.env.local", import.meta.url), "utf8").match(/PUBLISHABLE_KEY=(\S+)/)[1], { chromium } = createRequire(import.meta.url)("playwright");
const sql = (q) => execFileSync("psql", [DB, "-X", "-v", "ON_ERROR_STOP=1", "-Atc", q]).toString().trim(), tmp = mkdtempSync(`${tmpdir()}/alarf-r-`), ok = (m) => console.log("ok  ", m);
const TABLES = sql("select string_agg(tablename, ' ' order by tablename) from pg_tables where schemaname = 'public' and tablename <> 'push_devices'").split(" ");
// The text of every row, with the owner's id taken out, as a new account has a new one. 10.00 and 10 are the same amount: the history keeps amounts inside JSON, where a backup writes them short.
const print = () => { const uid = sql("select id from auth.users"); return Object.fromEntries([...TABLES, "project_summary"].map((t) => [t, sql(`select count(*) || ' ' || coalesce(md5(string_agg(x, '|' order by x)), '-') from (select regexp_replace(regexp_replace(replace((to_jsonb(t) - 'last_backup')::text, '${uid}', 'owner'), '\\.0+([],}])', '\\1', 'g'), '(\\.\\d)0([],}])', '\\1\\2', 'g') as x from public.${t} t) y`)])); };
const run = (env, ...a) => spawnSync("node", ["--experimental-strip-types", "scripts/restore.mjs", ...a], { env: { ...process.env, ...env }, encoding: "utf8" });

const b = await chromium.launch(), page = await (await b.newContext({ baseURL: APP })).newPage(); page.setDefaultTimeout(15_000);
await page.goto("/login"); await page.getByLabel("Email").fill("owner@example.com"); await page.getByLabel("Password").fill("kata-laluan-1"); await page.getByRole("button", { name: "Log in", exact: true }).click(); await page.getByRole("heading", { name: "Dashboard" }).waitFor();
await page.goto("/tetapan"); const [d] = await Promise.all([page.waitForEvent("download", { timeout: 60_000 }), page.getByRole("button", { name: "Download full backup" }).click()]);
assert.match(d.suggestedFilename(), /^al-arf-full-backup-\d{4}-\d\d-\d\d\.zip$/); const zip = `${tmp}/backup.zip`; await d.saveAs(zip); await page.getByText("Last full backup:").waitFor(); await b.close();
const before = print(); assert.ok(Number(before.expenses.split(" ")[0]) > 1000); ok(`a full backup is made: ${Object.entries(before).map(([k, v]) => `${k} ${v.split(" ")[0]}`).join(", ")}`);

assert.match(run({}, zip, "--check").stdout, /is sound/);
const env = { DATABASE_URL: DB, SUPABASE_URL: API, SUPABASE_KEY: KEY, OWNER_EMAIL: "owner@example.com", OWNER_PASSWORD: "kata-laluan-1" }, full = run(env, zip); assert.equal(full.status, 1); assert.match(full.stderr, /already has records/); assert.deepEqual(print(), before); ok("a restore refuses a system that already has records, and changes nothing");
execFileSync("cp", [zip, `${tmp}/bad.zip`]); execFileSync("mkdir", ["-p", `${tmp}/x`]); execFileSync("unzip", ["-q", zip, "-d", `${tmp}/x`]); writeFileSync(`${tmp}/x/data.json`, readFileSync(`${tmp}/x/data.json`, "utf8").replace(/"owners": ?\[\{.*?\}\]/s, '"owners":[]')); execFileSync("zip", ["-q", `${tmp}/bad.zip`, "data.json"], { cwd: `${tmp}/x` });
const bad = run({}, `${tmp}/bad.zip`, "--check"); assert.equal(bad.status, 1, bad.stdout); ok("a damaged backup is refused");

const was = sql("select id from auth.users"); execFileSync("npx", ["supabase", "db", "reset"], { stdio: "ignore" });
for (let i = 0; ; i++) { const r = await fetch(`${API}/auth/v1/signup`, { method: "POST", headers: { apikey: KEY, "content-type": "application/json" }, body: JSON.stringify({ email: "baru@example.com", password: "kata-laluan-9" }) }).catch(() => null); if (r?.ok) break; if (i > 30) throw new Error("no account"); await new Promise((f) => setTimeout(f, 1000)); }
assert.notEqual(sql("select id from auth.users"), was); assert.equal(sql("select count(*) from projects"), "0");
const done = run({ ...env, OWNER_EMAIL: "baru@example.com", OWNER_PASSWORD: "kata-laluan-9" }, zip); assert.equal(done.status, 0, done.stderr); assert.match(done.stdout, /Every table count and every file matches/);
assert.deepEqual(print(), before); ok("after a total loss, a new account holds the same records, figures and files");
console.log("Restore good.");
