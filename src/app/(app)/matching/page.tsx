import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MatchWorkspace } from "@/components/matching/workspace";
import { PageHeader } from "@/components/shared/display";
import type { Criteria } from "@/lib/buyer";
import { fromLead } from "@/lib/buyer";
import { param, type Params } from "@/lib/queries";
import { getProfile, requireUser } from "@/lib/supabase/server";
import { criteriaSchema, uuid } from "@/lib/validation";

export const metadata: Metadata = { title: "Buyer Matching" };

export default async function MatchingPage({ searchParams }: { searchParams: Promise<Params> }) {
  const query = await searchParams, id = param(query, "lead"), wantedId = param(query, "wanted");
  const { supabase } = await requireUser();
  const profile = await getProfile();
  const me = [profile.full_name, profile.ren_number, profile.phone].filter(Boolean).join("\n");
  if (!id && uuid.safeParse(wantedId).success) {
    const { data: w, error } = await supabase.from("wanted_posts").select("id, message, criteria, source_channel").eq("id", wantedId).maybeSingle();
    if (error) throw new Error(error.message);
    const own = criteriaSchema.safeParse(w?.criteria);
    if (!w || !own.success) notFound();
    return <><PageHeader title="Matches for another agent's buyer" description={<>Posted in {w.source_channel ?? "Telegram"}. <Link href="/wanted" className="text-brand hover:underline">Back to WTB Posts</Link></>} /><MatchWorkspace key={w.id} me={me} post message={w.message} criteria={own.data as Criteria} /></>;
  }
  if (!id) return <><PageHeader title="Buyer Matching" description="Paste the whole WTB message. Only listings that meet every mandatory point count as a match." /><MatchWorkspace key="new" me={me} /></>;
  if (!uuid.safeParse(id).success) notFound();
  const [lead, saved, short] = await Promise.all([
    supabase.from("leads").select("*").eq("id", id).maybeSingle(), supabase.from("buyer_searches").select("message, criteria").eq("lead_id", id).maybeSingle(), supabase.from("buyer_shortlist").select("listing_id").eq("lead_id", id),
  ]);
  const error = lead.error ?? saved.error ?? short.error;
  if (error) throw new Error(error.message);
  if (!lead.data || lead.data.category === "Owner") notFound();
  const l = lead.data, own = criteriaSchema.safeParse(saved.data?.criteria), criteria = (own.success ? own.data : fromLead(l)) as Criteria;
  return (
    <>
      <PageHeader title={`Matches for ${l.full_name}`} description={<Link href={`/leads/${l.id}`} className="text-brand hover:underline">Open lead profile</Link>} />
      <MatchWorkspace key={l.id} me={me} lead={{ id: l.id, name: l.full_name, phone: l.phone, whatsapp: l.whatsapp }} message={saved.data?.message ?? ""} criteria={criteria.reqs.length ? criteria : null} shortlist={short.data!.map((x) => x.listing_id)} />
    </>
  );
}
