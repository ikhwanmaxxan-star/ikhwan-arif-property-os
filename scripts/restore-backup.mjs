// Node 24. See docs/recovery.md. Test on a separate, migrated database first.
import { readFileSync } from "node:fs";
import { TABLES } from "../src/lib/backup.ts";

if (import.meta.main) {
  const [file, owner] = process.argv.slice(2);
  if (!file) throw new Error("Usage: restore-backup.mjs <records.json> <target user id>");
  writeRestore(readFileSync(file, "utf8"), owner, line => console.log(line));
}

export function writeRestore(text, owner, emit) {
  const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
  if (!uuid.test(owner ?? "")) throw new Error("Usage: restore-backup.mjs <records.json> <target user id>");
  const { app, version, tables, records } = JSON.parse(text);
  if (app !== "HartaOS" || version !== 1 || tables?.users?.length !== 1) throw new Error("Expected a single-user HartaOS v1 backup");
  const original = tables.users[0].id;
  if (!uuid.test(original)) throw new Error("Invalid source account");
  const quote = (s) => "'" + s.replaceAll("'", "''") + "'";
  let total = 0;
  for (const [name, rows] of Object.entries(tables)) {
    const keys = Object.hasOwn(TABLES, name) && TABLES[name];
    if (!keys || !Array.isArray(rows)) throw new Error("Unexpected table in backup");
    const seen = new Set();
    const columns = Object.keys(rows[0] ?? {});
    for (const row of rows) {
      if (columns.length !== Object.keys(row).length || columns.some(k => !Object.hasOwn(row, k) || !/^[a-z][a-z0-9_]*$/.test(k))) {
        throw new Error("Inconsistent columns in " + name);
      }
      if (keys.some(k => row[k] == null)) throw new Error("Missing key in " + name);
      const key = JSON.stringify(keys.map(k => row[k]));
      if (seen.has(key)) throw new Error("Duplicate key in " + name);
      seen.add(key);
      if (name === "users") continue;
      if (row.user_id !== original) throw new Error("Unexpected account in " + name);
      row.user_id = owner;
      if (row.storage_path != null) {
        if (!row.storage_path.startsWith(original + "/")) throw new Error("Wrong photo owner");
        row.storage_path = owner + row.storage_path.slice(original.length);
      }
    }
    total += rows.length;
  }
  if (records !== total) throw new Error("Record count does not match backup");

  const profile = { ...tables.users[0] };
  for (const key of ["id", "email", "created_at", "updated_at", "is_owner"]) delete profile[key];
  const names = Object.keys(profile).map(k => '"' + k + '"').join(", ");
  const targets = Object.keys(tables).filter(t => t !== "users" && tables[t].length);
  emit(`\\set ON_ERROR_STOP on
begin;
set local standard_conforming_strings = on;
set local lock_timeout = '10s';
  lock table public.users${targets.map(t => ", public." + t).join("")} in share row exclusive mode;
  do $$ begin
    if not exists (select from public.users where id = '${owner}'${typeof tables.users[0].is_owner === "boolean" ? " and is_owner = " + tables.users[0].is_owner : ""}) then
      raise exception 'Missing destination account or different account role';
    end if;
end $$;
-- Suppress history generation during replay. Check every affected foreign key below.
set local session_replication_role = replica;
  create or replace function pg_temp.put(t text, keys text, rows jsonb) returns void language plpgsql as $$
  declare cols text; matched int;
  begin
    if exists (select from jsonb_object_keys(rows->0) as k
      where not exists (select from information_schema.columns where table_schema = 'public' and table_name = t and column_name = k)) then
      raise exception 'Unknown column in %. Check migrations.', t;
    end if;
    select string_agg(quote_ident(column_name), ', ' order by ordinal_position) into cols from information_schema.columns
      where table_schema = 'public' and table_name = t and is_generated = 'NEVER' and rows->0 ? column_name;
    -- Ignore only a repeated primary key. A different id sharing a unique code must abort.
    execute format('insert into public.%I (%s) overriding system value select %s from jsonb_populate_recordset(null::public.%I, $1) on conflict (%s) do nothing',
      t, cols, cols, t, keys) using rows;
    -- Compare typed values, including timestamps. A same-id edit also needs manual resolution.
    execute format('select count(*) from (select %s from jsonb_populate_recordset(null::public.%I, $1)) incoming
      join (select %s from public.%I) actual using (%s) where to_jsonb(incoming) = to_jsonb(actual)', cols, t, cols, t, keys)
      into matched using rows;
    if matched <> jsonb_array_length(rows) then raise exception 'Conflicting records in %', t; end if;
end $$;`);
  if (names) emit(`update public.users set (${names}) = (select ${names} from jsonb_populate_record(null::public.users, ${quote(JSON.stringify(profile))})) where id = '${owner}';`);
  for (const name of targets) {
    const rows = tables[name];
    for (let i = 0; i < rows.length; i += 500) {
      emit(`select pg_temp.put('${name}', '${TABLES[name].join(", ")}', ${quote(JSON.stringify(rows.slice(i, i + 500)))}::jsonb);`);
    }
  }
  emit(`set local session_replication_role = origin;
-- HartaOS uses MATCH SIMPLE, including composite (record_id, user_id) references.
  do $$ declare fk record; missing boolean;
  begin
    for fk in
      select c.conname, c.conrelid::regclass child, c.confrelid::regclass parent,
        string_agg(format('a.%I is not null', a.attname), ' and ') present,
        string_agg(format('a.%I = b.%I', a.attname, b.attname), ' and ') linked
      from pg_constraint c
      cross join lateral unnest(c.conkey, c.confkey) as pair(src, dst)
      join pg_attribute a on a.attrelid = c.conrelid and a.attnum = pair.src
      join pg_attribute b on b.attrelid = c.confrelid and b.attnum = pair.dst
      where c.contype = 'f' and c.conrelid in (${["users", ...targets].map(t => "'public." + t + "'::regclass").join(", ")})
      group by c.oid, c.conname, c.conrelid, c.confrelid
    loop
      execute format('select exists(select from %s a where %s and not exists(select from %s b where %s))',
        fk.child, fk.present, fk.parent, fk.linked) into missing;
      if missing then raise exception 'Broken reference in % (%)', fk.child, fk.conname; end if;
    end loop;
end $$;`);
  // The next new record must not reuse a restored number
  emit(`do $$ declare r record; begin
    for r in select c.table_name t, c.column_name k, pg_get_serial_sequence('public.' || c.table_name, c.column_name) s, c.column_default d
      from information_schema.columns c where c.table_schema = 'public' and (c.column_default like '%nextval%' or c.is_identity = 'YES') loop
      execute format('select setval(%L, greatest((select last_value from %s), (select coalesce(max(nullif(regexp_replace(%I::text, ''\\D'', '''', ''g''), '''')::bigint), 1) from public.%I)))',
        coalesce(r.s, substring(r.d from 'nextval\\(''([^'']+)''')), coalesce(r.s, substring(r.d from 'nextval\\(''([^'']+)''')), r.k, r.t);
    end loop;
end $$;`);
  emit("commit;");
}
