import assert from "node:assert/strict";
import { test } from "node:test";
import { writeRestore } from "../scripts/restore-backup.mjs";
import { takePhotos } from "../src/lib/submission-photos.ts";
import { mediaArchive } from "../src/lib/backup-media.ts";

const owner = "10000000-0000-4000-8000-000000000001";
const id = "20000000-0000-4000-8000-000000000002";
const folder = owner + "/submissions/" + id;
const names = ["0.jpg", "0.thumb.jpg", "1.jpg", "1.thumb.jpg"];
const paths = names.map(n => folder + "/" + n);
const backup = {
  app: "HartaOS", version: 1, records: 3,
  tables: { users: [{ id: owner, full_name: "Example" }], submissions: [{ id, user_id: owner }],
    property_images: [{ id, user_id: owner, storage_path: owner + "/" + id + "/a.jpg" }], master_photos: [] },
};

function fake(count, files = names, failure = "") {
  const removed = [], copied = [];
  const bucket = {
    list: async () => ({ data: files.map(name => ({ name })), error: failure === "list" }),
    copy: async source => { copied.push(source); return { error: failure === source }; },
    remove: async list => { removed.push(...list); return { error: failure === "cleanup" }; },
    download: async path => ({ data: failure === path ? null : new Blob([path]) }),
  };
  const db = {
    storage: { from: () => bucket },
    from: () => ({
      select: () => ({ eq: () => ({ count, error: failure === "count" }) }),
      insert: () => ({ select: () => ({ single: () => ({ data: { id }, error: failure === "insert" }) }) }),
    }),
  };
  return { removed, copied, db, run: () => takePhotos(db, owner, id, "listing", false) };
}

for (const [count, moved] of [[28, 2], [29, 1], [30, 0], [31, 0]]) {
  test("only confirmed pairs removed with " + count + " existing photos", async () => {
    const f = fake(count);
    assert.deepEqual(await f.run(), { moved, review: moved < 2 });
    assert.deepEqual(f.removed, paths.slice(0, moved * 2));
  });
}
for (const failure of ["list", "count", "insert"]) {
  test("retain all originals on " + failure + " failure", async () => {
    const f = fake(0, names, failure);
    assert.deepEqual(await f.run(), { moved: 0, review: true });
    assert.deepEqual(f.removed, []);
  });
}
test("missing thumbnail and partial copies stay attached", async () => {
  const f = fake(0, names.slice(0, 3), paths[1]);
  assert.deepEqual(await f.run(), { moved: 0, review: true });
  assert.deepEqual(f.copied, paths.slice(0, 2));
  assert.ok(f.removed.every(path => !path.startsWith(folder)));
});
test("cleanup problems require review", async () => {
  assert.deepEqual(await fake(0, names, "cleanup").run(), { moved: 2, review: true });
});
test("ZIP has records, inventory, original, thumbnail and submission files", async () => {
  const progress = [];
  const blob = await mediaArchive(fake(0).db, backup, n => progress.push(n));
  const text = await blob.text();
  assert.deepEqual(progress, [1, 2, 3, 4, 5, 6]);
  for (const name of ["records.json", "files.json", "a.jpg", "a.thumb.jpg", ...paths]) assert.ok(text.includes(name));
});
test("unreadable media aborts archive", async () => {
  for (const failure of ["list", paths[1]]) {
    await assert.rejects(mediaArchive(fake(0, names, failure).db, backup, () => {}));
  }
});

test("restore remaps the owner's path without changing free text", () => {
  const sample = structuredClone(backup);
  sample.tables.users[0].full_name = "Example " + owner;
  const sql = [];
  writeRestore(JSON.stringify(sample), id, line => sql.push(line));
  assert.ok(sql.join("\n").includes("Example " + owner));
  assert.ok(sql.join("\n").includes(id + "/" + id + "/a.jpg"));
});
test("invalid backup is rejected before any SQL is emitted", () => {
  for (const input of [{ ...backup, records: 2 }, { ...backup, tables: { ...backup.tables, unknown: [] } },
    { ...backup, tables: { ...backup.tables, submissions: [{ id, user_id: id }] } }]) {
    const sql = [];
    assert.throws(() => writeRestore(JSON.stringify(input), id, line => sql.push(line)));
    assert.equal(sql.length, 0);
  }
});
