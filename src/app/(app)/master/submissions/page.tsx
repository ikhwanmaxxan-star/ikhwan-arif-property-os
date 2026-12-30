import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { ExternalLink, FlaskConical, Inbox } from "lucide-react";
import { DemoButton } from "@/components/layout/top-bar";
import { SubmissionButtons, SubmissionLink } from "@/components/submissions/controls";
import { EmptyState, PageHeader, Panel, StatusBadge } from "@/components/shared/display";
import { IMAGE_BUCKET } from "@/lib/constants";
import { formatDateTime } from "@/lib/format";
import { getProfile, requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Agent Submissions" };

export default async function SubmissionsPage() {
  const { supabase, user } = await requireUser();
  if ((await getProfile()).demo_mode) return <><PageHeader title="Agent Submissions" /><EmptyState icon={FlaskConical} title="Submissions work in Live Mode" description="Real listings from agents are kept apart from the fictional ones."><DemoButton on={false} label="Switch to Live Mode" /></EmptyState></>;
  const [link, list] = await Promise.all([supabase.from("submission_links").select("token, active").maybeSingle(), supabase.from("submissions").select("*").order("status", { ascending: false }).order("created_at", { ascending: false }).limit(50)]);
  const error = link.error ?? list.error;
  if (error) throw new Error(error.message);
  const h = await headers(), host = h.get("x-forwarded-host") ?? h.get("host"), url = link.data ? `${h.get("x-forwarded-proto") ?? "http"}://${host}/submit/${link.data.token}` : null;
  const bucket = supabase.storage.from(IMAGE_BUCKET);
  const photos = new Map(await Promise.all(list.data!.map(async (s) => {
    const folder = `${user.id}/submissions/${s.id}`, { data } = await bucket.list(folder), paths = (data ?? []).filter((f) => f.name.endsWith(s.status === "New" ? ".thumb.jpg" : ".jpg")).map((f) => `${folder}/${f.name}`);
    return [s.id, paths.length ? ((await bucket.createSignedUrls(paths, 3600)).data ?? []).flatMap((x) => (x.signedUrl ? [x.signedUrl] : [])) : []] as const;
  })));
  return (
    <>
      <PageHeader title="Agent Submissions" description="Agents send listings and photos through your link. You check each one before it joins your listings." />
      <div className="space-y-5">
        <Panel title="Your link"><SubmissionLink url={url} active={link.data?.active ?? false} /></Panel>
        {list.data!.length ? <ul className="space-y-4">{list.data!.map((s) => (
          <li key={s.id} className="rounded-xl border bg-card p-5" data-submission={s.id}>
            <div className="flex flex-wrap items-start justify-between gap-2"><div className="min-w-0"><h2 className="font-semibold break-words">{s.agent_name}</h2><p className="text-sm text-muted-foreground">{[s.agent_phone, s.agency_name, s.agent_ren, formatDateTime(s.created_at)].filter(Boolean).join(", ")}</p></div><StatusBadge value={s.status} /></div>
            <p className="mt-3 max-h-60 overflow-y-auto rounded-lg bg-muted/60 p-3 text-sm break-words whitespace-pre-line">{s.message}</p>
            {s.source_url && <a href={s.source_url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline">Original post<ExternalLink className="size-3" /></a>}
            {s.status === "Accepted" && !!photos.get(s.id)?.length && (
              <div className="my-3 text-sm">
                <p className="text-warn">Files remain on this submission. Save them before deleting this record.</p>
                <div className="flex flex-wrap gap-3">{photos.get(s.id)!.map((url, i) => (
                  <a className="underline" key={url} href={url} target="_blank" rel="noopener noreferrer">Open file {i + 1}</a>
                ))}</div>
              </div>
            )}
            {s.status === "New" && (photos.get(s.id)?.length ?? 0) > 0 && <ul className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-6">{photos.get(s.id)!.map((u, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <li key={u} className="aspect-[4/3] overflow-hidden rounded-lg border bg-muted"><img src={u} alt={`Photo ${i + 1} from ${s.agent_name}`} className="size-full object-cover" /></li>))}</ul>}
            <p className="mt-3 text-sm text-muted-foreground">Agent allows: {[s.coa_ok && "co-agency", s.ads_ok && "advertising", s.photos_ok && "photos in advertisements"].filter(Boolean).join(", ") || "nothing yet, so ask first"}</p>
            <div className="mt-4 flex flex-wrap items-center gap-3"><SubmissionButtons id={s.id} isNew={s.status === "New"} />{s.import_id && <Link href={`/master?import=${s.import_id}`} className="text-sm font-medium text-brand hover:underline">View listing</Link>}</div>
          </li>
        ))}</ul> : <EmptyState icon={Inbox} title="No listings sent yet" description="Share your link with agents you co-broke with." />}
      </div>
    </>
  );
}
