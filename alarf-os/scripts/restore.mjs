// Puts a full backup (Settings > Full backup) into an EMPTY Al-Arf database. See docs/BACKUP_AND_RECOVERY.md.
//   node --experimental-strip-types scripts/restore.mjs BACKUP.zip [--check]
// --check only verifies the ZIP. A restore also needs these in the environment, never in a file in this repository:
//   DATABASE_URL, SUPABASE_URL, SUPABASE_KEY (publishable), OWNER_EMAIL, OWNER_PASSWORD
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { counts, filePaths } from "../src/lib/full-backup.ts";

const ORDER = ["settings", "owners", "projects", "expenses", "vouchers", "voucher_counter", "sale_money", "media", "documents", "listings", "staff", "payslips", "entries", "duplicate_reviews", "tasks", "activity", "filings", "company_files", "cash_checks", "cash_plans"];
const TYPES = { jpg: "image/jpeg", png: "image/png", webp: "image/webp", pdf: "application/pdf", mp4: "video/mp4", mov: "video/quicktime", webm: "video/webm" };
const [zip, flag] = process.argv.slice(2), stop = (m) => { throw new Error(m); };
if (!zip) stop("Name the backup ZIP.");
const dir = mkdtempSync(join(tmpdir(), "alarf-restore-")), sha = (b) => createHash("sha256").update(b).digest("hex");

try {
  execFileSync("unzip", ["-q", zip, "-d", dir]);
  const m = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8")), raw = readFileSync(join(dir, "data.json"), "utf8"), old = JSON.parse(raw);
  if (m.app !== "al-arf-os" || m.format !== 1) stop("This is not an Al-Arf full backup.");
  if (m.missing.length) stop(`This backup is incomplete: ${m.missing.length} files are missing.`);
  if (JSON.stringify(counts(old)) !== JSON.stringify(m.tables)) stop("The records do not match the list in the backup.");
  const unknown = Object.keys(old).filter((t) => !ORDER.includes(t)); if (unknown.length) stop(`Unknown tables: ${unknown.join(", ")}`);
  const listed = new Set(m.files.map((f) => f.path)); for (const p of filePaths(old, m.videos)) if (!listed.has(p) || p.includes("..")) stop(`Not in the backup: ${p}`);
  for (const f of m.files) if (sha(readFileSync(join(dir, "files", f.path))) !== f.sha256) stop(`Damaged file: ${f.path}`);
  console.log(`Backup of ${m.made} is sound: ${Object.values(m.tables).reduce((a, b) => a + b, 0)} records, ${m.files.length} files.${m.videos ? "" : " Videos were left out."}`);

  if (flag !== "--check") {
    const { DATABASE_URL, SUPABASE_URL, SUPABASE_KEY, OWNER_EMAIL, OWNER_PASSWORD } = process.env;
    if (![DATABASE_URL, SUPABASE_URL, SUPABASE_KEY, OWNER_EMAIL, OWNER_PASSWORD].every(Boolean)) stop("Set DATABASE_URL, SUPABASE_URL, SUPABASE_KEY, OWNER_EMAIL and OWNER_PASSWORD.");
    const psql = (...a) => execFileSync("psql", [DATABASE_URL, "-X", "-v", "ON_ERROR_STOP=1", "-At", ...a]).toString().trim();
    const { createClient } = await import("@supabase/supabase-js"), db = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
    const { data: who, error } = await db.auth.signInWithPassword({ email: OWNER_EMAIL, password: OWNER_PASSWORD }); if (error) stop("Could not sign in. Create the owner's account in the new system first.");
    if (psql("-c", `select count(*) from auth.users where id = '${who.user.id}'`) !== "1") stop("DATABASE_URL and SUPABASE_URL are not the same project.");
    // The new account has its own id, which is also the first folder of every file.
    const mine = (s) => s.replaceAll(m.user_id, who.user.id), data = JSON.parse(mine(raw)), used = ORDER.filter((t) => data[t]);
    for (const t of used.filter((t) => t !== "settings")) if (psql("-c", `select count(*) from public.${t}`) !== "0") stop(`Nothing was restored: ${t} already has records. Restore only into an empty system.`);

    for (const f of m.files) {
      const { error: bad } = await db.storage.from("files").upload(mine(f.path), readFileSync(join(dir, "files", f.path)), { contentType: TYPES[f.path.split(".").pop()], cacheControl: "31536000", upsert: false });
      if (bad && !/exists/i.test(bad.message)) stop(`Upload failed: ${f.path}: ${bad.message}`);
    }
    // Rules that number, date or refuse records are off for this transaction only, so everything returns exactly as it was.
    const sql = ["begin;", "set local session_replication_role = replica;", "delete from public.settings;"];
    for (const t of used) if (data[t].length) {
      const cols = Object.keys(data[t][0]).map((c) => `"${c}"`).join(", "), json = JSON.stringify(data[t]); if (json.includes("$alarf$")) stop("Unexpected text in the records.");
      sql.push(`insert into public.${t} (${cols}) select ${cols} from jsonb_populate_recordset(null::public.${t}, $alarf$${json}$alarf$::jsonb);`);
    }
    sql.push("commit;"); writeFileSync(join(dir, "restore.sql"), sql.join("\n"), { mode: 0o600 }); psql("-q", "-f", join(dir, "restore.sql"));

    for (const t of used) { const n = Number(psql("-c", `select count(*) from public.${t}`)); if (n !== m.tables[t]) stop(`${t}: ${n} records, expected ${m.tables[t]}`); }
    for (const f of m.files) { const { data: b } = await db.storage.from("files").download(mine(f.path)); if (!b || sha(Buffer.from(await b.arrayBuffer())) !== f.sha256) stop(`The stored file differs: ${f.path}`); }
    console.log("Restored. Every table count and every file matches the backup.");
  }
} catch (e) { console.error(e.message); process.exitCode = 1; } finally { rmSync(dir, { recursive: true, force: true }); }
