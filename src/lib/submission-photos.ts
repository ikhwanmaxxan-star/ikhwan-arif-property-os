import type { requireUser } from "./supabase/server";
import { IMAGE_BUCKET, MAX_IMAGES } from "./constants.ts";

type Client = Awaited<ReturnType<typeof requireUser>>["supabase"];

/** Only remove sources whose copies and database row have all been confirmed. */
export async function takePhotos(db: Client, user: string, submission: string, listing: string, allowed: boolean) {
  const bucket = db.storage.from(IMAGE_BUCKET);
  const folder = `${user}/submissions/${submission}`;
  const [files, existing] = await Promise.all([
    bucket.list(folder),
    db.from("master_photos").select("id", { count: "exact", head: true }).eq("listing_id", listing),
  ]);
  if (files.error || existing.error || existing.count === null) return { moved: 0, review: true };
  const names = new Set(files.data.map((file) => file.name));
  const copied: string[] = [];
  for (const name of [...names].sort()) {
    if (existing.count + copied.length / 2 >= MAX_IMAGES) break;
    const small = name.replace(/\.jpg$/, ".thumb.jpg");
    if (!/^\d\.jpg$/.test(name) || !names.has(small)) continue;
    const base = `${user}/${listing}/${crypto.randomUUID()}`;
    const source = [`${folder}/${name}`, `${folder}/${small}`];
    const target = [base + ".jpg", base + ".thumb.jpg"];
    const results = await Promise.all(source.map((path, i) => bucket.copy(path, target[i])));
    if (results.some((r) => r.error)) {
      const partial = target.filter((_, i) => !results[i].error);
      if (partial.length) await bucket.remove(partial);
      continue;
    }
    const saved = await db.from("master_photos").insert({ listing_id: listing, storage_path: target[0] }).select("id").single();
    // On an ambiguous response the write may have committed. Keep both copies for review.
    if (saved.error || !saved.data) continue;
    copied.push(...source);
  }
  const moved = copied.length / 2;
  if (moved && allowed) {
    const permission = await db.from("master_listings").update({ photo_permission: "Allowed" }).eq("id", listing).select("id").single();
    if (permission.error) return { moved, review: true };
  }
  const cleanup = copied.length ? await bucket.remove(copied) : null;
  return { moved, review: copied.length !== names.size || Boolean(cleanup?.error) };
}
