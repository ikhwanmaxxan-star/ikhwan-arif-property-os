import { createClient } from "./supabase/client";

export const MAX_FILE = 50 * 1024 * 1024;
const VIDEO: Record<string, string> = { "video/mp4": "mp4", "video/quicktime": "mov", "video/webm": "webm" };

/** Re-encodes a photo in the browser: a smaller upload, and the location stored by the phone is dropped. */
async function shrink(file: File, max: number, type: "image/jpeg" | "image/png") {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, max / Math.max(bitmap.width, bitmap.height)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(bitmap.width * k)); c.height = Math.max(1, Math.round(bitmap.height * k));
  c.getContext("2d")!.drawImage(bitmap, 0, 0, c.width, c.height);
  bitmap.close();
  return new Promise<Blob>((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error("The photo could not be processed."))), type, 0.85));
}

/** Saves one file and returns its path. Throws a message that can be shown as it is. */
export async function upload(file: File, folder: string) {
  const db = createClient(), { data } = await db.auth.getUser();
  if (!data.user) throw new Error("Your session has ended. Log in again.");
  let body: Blob = file, ext = "jpg", type = "image/jpeg";
  if (VIDEO[file.type] || file.type === "application/pdf") {
    if (file.size > MAX_FILE) throw new Error(`${file.name} is over 50MB. For a long video, paste a YouTube or Google Drive link instead.`);
    type = file.type; ext = VIDEO[type] ?? "pdf";
  } else if (file.type.startsWith("image/")) {
    if (folder === "logo") { type = "image/png"; ext = "png"; }
    body = await shrink(file, folder === "logo" ? 600 : 2000, type as "image/jpeg").catch(() => { throw new Error(`${file.name} could not be read. Use a JPG or PNG photo.`); });
  } else throw new Error(`${file.name}: this type of file is not supported.`);
  const path = `${data.user.id}/${folder}/${crypto.randomUUID()}.${ext}`;
  const { error } = await db.storage.from("files").upload(path, body, { contentType: type, cacheControl: "31536000" });
  if (error) { console.error(error); throw new Error(`${file.name} failed to upload. Check your internet and try again.`); }
  return path;
}

export async function removeFiles(paths: (string | null | undefined)[]) {
  const list = paths.filter((p): p is string => Boolean(p));
  if (list.length) await createClient().storage.from("files").remove(list);
}
