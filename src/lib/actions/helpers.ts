import "server-only";
import type { z } from "zod";
import { IMAGE_BUCKET } from "@/lib/constants";
import type { requireUser } from "@/lib/supabase/server";
import type { Result } from "@/lib/types";
import { fieldErrors } from "@/lib/validation";

export const fail = (error: string, fields?: Record<string, string>): { ok: false; error: string; fieldErrors?: Record<string, string> } =>
  ({ ok: false, error, ...(fields ? { fieldErrors: fields } : {}) });

export const invalid = (e: z.ZodError) => fail("Please check the highlighted fields.", fieldErrors(e));

/** Turns database errors into messages a person can act on; logs the detail server-side. */
export function dbFail(context: string, e: { code?: string; message: string }): Extract<Result, { ok: false }> {
  console.error(`[${context}]`, e.code, e.message);
  if (e.code === "23505") return fail("This record already exists.");
  if (e.code === "23514" || e.code === "22P02" || e.code === "22003") return fail("Some values are not allowed. Please check the form.");
  if (e.code === "23503") return fail("A linked record no longer exists. Refresh and try again.");
  if (e.code === "PGRST116") return fail("This record no longer exists.");
  return fail("Something went wrong while saving. Please try again.");
}

type Client = Awaited<ReturnType<typeof requireUser>>["supabase"];
/** Runs a delete, then removes the photo files of the listings that are really gone. */
export async function cleaningPhotos<R extends { error: unknown }>(supabase: Client, by: "id" | "import_id", value: string, remove: () => PromiseLike<R>): Promise<R> {
  const { data: before } = await supabase.from("master_photos").select("storage_path, master_listings!inner(id)").eq(`master_listings.${by}`, value).limit(1000);
  const result = await remove();
  const paths = (before ?? []).map((x) => x.storage_path);
  if (result.error || !paths.length) return result;
  for (let i = 0; i < paths.length; i += 100) {
    const part = paths.slice(i, i + 100);
    const { data: left, error } = await supabase.from("master_photos").select("storage_path").in("storage_path", part);
    const gone = error ? [] : part.filter((x) => !left.some((l) => l.storage_path === x));
    const files = gone.length ? await supabase.storage.from(IMAGE_BUCKET).remove(gone.flatMap((x) => [x, x.replace(/\.jpg$/, ".thumb.jpg")])) : null;
    if (error || files?.error) console.error("[cleaningPhotos]", (error ?? files!.error)!.message);
  }
  return result;
}
