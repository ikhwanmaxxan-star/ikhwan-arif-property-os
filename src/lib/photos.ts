import { addImage } from "./actions/properties";
import { IMAGE_BUCKET } from "./constants";
import { createClient } from "./supabase/client";

async function toJpeg(bitmap: ImageBitmap, maxSide: number, quality: number) {
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Could not process photo"))), "image/jpeg", quality));
}

/**
 * Re-encodes each photo in the browser (smaller uploads, no GPS metadata, and
 * nothing but real image data gets stored), then saves full size + thumbnail.
 * Returns the names of files that failed.
 */
export async function uploadPhotos(propertyId: string, files: File[], onProgress?: (done: number) => void, register = addImage) {
  const supabase = createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) throw new Error("Your session has expired. Sign in again.");
  const bucket = supabase.storage.from(IMAGE_BUCKET);
  const failed: string[] = [];
  for (const [i, file] of files.entries()) {
    const base = `${data.user.id}/${propertyId}/${crypto.randomUUID()}`;
    const paths = [`${base}.jpg`, `${base}.thumb.jpg`];
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      const blobs = [await toJpeg(bitmap, 1920, 0.85), await toJpeg(bitmap, 560, 0.8)];
      bitmap.close();
      const uploads = await Promise.all(paths.map((p, n) => bucket.upload(p, blobs[n], { contentType: "image/jpeg", cacheControl: "31536000" })));
      const bad = uploads.find((u) => u.error);
      if (bad?.error) throw bad.error;
      const saved = await register(propertyId, paths[0]);
      if (!saved.ok) throw new Error(saved.error);
    } catch (e) {
      console.error("Photo upload failed", e);
      await bucket.remove(paths).catch(() => undefined);
      failed.push(file.name);
    }
    onProgress?.(i + 1);
  }
  return failed;
}

/** Photos an agent attaches to a submission. Numbered names, because the storage rules only accept those. Returns how many failed. */
export async function uploadSubmissionPhotos(folder: string, files: File[]) {
  const bucket = createClient().storage.from(IMAGE_BUCKET);
  let failed = 0;
  for (const [i, file] of files.slice(0, 10).entries()) {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
      const blobs = [await toJpeg(bitmap, 1920, 0.85), await toJpeg(bitmap, 560, 0.8)];
      bitmap.close();
      for (const [n, name] of [`${i}.jpg`, `${i}.thumb.jpg`].entries()) { const { error } = await bucket.upload(`${folder}/${name}`, blobs[n], { contentType: "image/jpeg" }); if (error) throw error; }
    } catch (e) { console.error("Photo upload failed", e); failed++; }
  }
  return failed;
}
