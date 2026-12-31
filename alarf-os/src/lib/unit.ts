import "server-only";
import { cache } from "react";
import { createClient } from "./supabase/server";
import type { Unit } from "./listing";

export const SITE = process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3100";
const SLUG = /^[a-z0-9-]{6,70}$/;

/** The open sale page with this link, or null. Needs no login: the database decides what a visitor may see. */
export const getUnit = cache(async (slug: string) => {
  if (!SLUG.test(slug)) return null;
  const db = await createClient(), { data, error } = await db.rpc("open_listing", { p_slug: slug });
  if (error) throw new Error(error.message);
  return data as Unit | null;
});
/** Links last six hours, so photos stop opening soon after a page is closed. */
export async function withLinks(u: Unit): Promise<Unit> {
  const paths = [...u.media.map((m) => m.path), u.logo_path].filter((p): p is string => Boolean(p));
  if (!paths.length) return u;
  const { data, error } = await (await createClient()).storage.from("files").createSignedUrls(paths, 21600);
  if (error) console.error("[unit files]", error.message);
  const l = new Map(data?.flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl]] : [])));
  return { ...u, logo: l.get(u.logo_path ?? ""), media: u.media.map((m) => ({ ...m, src: l.get(m.path ?? "") })) };
}
/** The photo that stands for the house: the first after photo, or the first before photo. */
export const coverOf = (u: Unit) => u.media.find((m) => m.kind === "after") ?? u.media.find((m) => m.kind === "before");
