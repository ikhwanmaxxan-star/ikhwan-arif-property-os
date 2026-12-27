import { createClient } from "@/lib/supabase/server";
import { coverOf, getUnit } from "@/lib/unit";

/** The preview picture shown when the link is shared. Its address never expires while the page is open. */
export async function GET(_: Request, { params }: { params: Promise<{ slug: string }> }) {
  const u = await getUnit((await params).slug), path = u && coverOf(u)?.path;
  const { data } = path ? await (await createClient()).storage.from("files").download(path) : { data: null };
  if (!data) return new Response("Photo not found.", { status: 404 });
  return new Response(data, { headers: { "content-type": data.type || "image/jpeg", "cache-control": "public, max-age=3600" } });
}
