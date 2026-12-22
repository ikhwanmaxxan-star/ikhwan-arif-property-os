// Turns a backup downloaded from Settings into SQL that puts it back.
//   node scripts/restore-backup.mjs hartaos-backup-2026-12-22.json <owner's user id> | psql "$DB_URL" -v ON_ERROR_STOP=1
// Run it on a project with every migration applied, after creating the owner account in the app. Records that are
// already there are kept as they are, so it can also bring back what was deleted. All or nothing: it is one transaction.
import { readFileSync } from "node:fs";

const [file, owner] = process.argv.slice(2);
if (!file || !/^[0-9a-f-]{36}$/.test(owner ?? "")) { console.error("Usage: restore-backup.mjs <backup.json> <owner's user id>"); process.exit(1); }
let text = readFileSync(file, "utf8");
const first = JSON.parse(text);
if (first.app !== "HartaOS" || first.version !== 1) { console.error("This is not a HartaOS backup."); process.exit(1); }
// A new project gives the owner a new id
text = text.replaceAll(first.tables.users[0].id, owner);
const { tables } = JSON.parse(text);
const quote = (s) => `'${s.replaceAll("'", "''")}'`;

console.log("begin;\nset local standard_conforming_strings = on;\nset local session_replication_role = replica; -- no history or codes are written twice");
console.log(`create function pg_temp.put(t text, rows jsonb) returns void language plpgsql as $$
declare cols text;
begin
  select string_agg(quote_ident(column_name), ', ') into cols from information_schema.columns
    where table_schema = 'public' and table_name = t and is_generated = 'NEVER' and rows->0 ? column_name;
  execute format('insert into public.%I (%s) overriding system value select %s from jsonb_populate_recordset(null::public.%I, $1) on conflict do nothing', t, cols, cols, t) using rows;
end $$;`);
const { id, email, created_at, updated_at, ...profile } = tables.users[0];
void [id, email, created_at, updated_at];
const names = Object.keys(profile).map((k) => `"${k}"`).join(", ");
console.log(`update public.users set (${names}) = (select ${names} from jsonb_populate_record(null::public.users, ${quote(JSON.stringify(profile))})) where id = '${owner}';`);
for (const [name, rows] of Object.entries(tables)) {
  if (name === "users") continue;
  for (let i = 0; i < rows.length; i += 500) console.log(`select pg_temp.put('${name}', ${quote(JSON.stringify(rows.slice(i, i + 500)))}::jsonb);`);
}
// The next new record must not reuse a restored number
console.log(`do $$ declare r record; begin
  for r in select c.table_name t, c.column_name k, pg_get_serial_sequence('public.' || c.table_name, c.column_name) s, c.column_default d
    from information_schema.columns c where c.table_schema = 'public' and (c.column_default like '%nextval%' or c.is_identity = 'YES') loop
    execute format('select setval(%L, greatest((select last_value from %s), (select coalesce(max(nullif(regexp_replace(%I::text, ''\\D'', '''', ''g''), '''')::bigint), 1) from public.%I)))',
      coalesce(r.s, substring(r.d from 'nextval\\(''([^'']+)''')), coalesce(r.s, substring(r.d from 'nextval\\(''([^'']+)''')), r.k, r.t);
  end loop;
end $$;`);
console.log("commit;");
