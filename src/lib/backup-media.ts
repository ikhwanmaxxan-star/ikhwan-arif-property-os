import { downloadZip } from "client-zip";
import type { readBackup } from "./backup";
import { IMAGE_BUCKET } from "./constants.ts";

type Snapshot = Awaited<ReturnType<typeof readBackup>>;
type Client = Parameters<typeof readBackup>[0];

/** Read original and thumbnail pairs, plus any files still attached to agent submissions. */
export async function mediaArchive(db: Client, backup: Snapshot, progress: (files: number) => void) {
  const { tables } = backup;
  const owner = tables.users[0]?.id;
  if (tables.users.length !== 1 || typeof owner !== "string" || !/^[a-f0-9-]{36}$/.test(owner)) {
    throw new Error("Could not identify backup owner");
  }
  const bucket = db.storage.from(IMAGE_BUCKET);
  const paths = new Set<string>();
  for (const row of [...tables.property_images, ...tables.master_photos]) {
    const path = row.storage_path;
    if (typeof path !== "string" || !path.startsWith(owner + "/") || !/^[a-f0-9-]+\/[a-f0-9-]+\/[a-zA-Z0-9_-]+\.jpg$/.test(path)) {
      throw new Error("Unexpected photo path");
    }
    paths.add(path);
    paths.add(path.replace(/\.jpg$/, ".thumb.jpg"));
  }
  for (const row of tables.submissions) {
    if (!/^[a-f0-9-]{36}$/.test(String(row.id))) throw new Error("Unexpected submission ID");
    const folder = `${owner}/submissions/${row.id}`;
    // The submission form allows ten originals and ten thumbnails.
    const { data, error } = await bucket.list(folder);
    if (error) throw error;
    for (const file of data) {
      if (!/^\d(\.thumb)?\.jpg$/.test(file.name)) throw new Error("Unexpected submission file");
      paths.add(folder + "/" + file.name);
    }
  }

  async function* entries() {
    yield { name: "records.json", input: JSON.stringify(backup) };
    const manifest = [];
    for (const path of paths) {
      const { data, error } = await bucket.download(path);
      if (error || !data?.size) throw new Error("Missing or unreadable photo");
      const name = IMAGE_BUCKET + "/" + path;
      manifest.push({ name, bytes: data.size });
      yield { name, input: data };
      progress(manifest.length);
    }
    yield { name: "files.json", input: JSON.stringify(manifest) };
  }
  return downloadZip(entries()).blob();
}
