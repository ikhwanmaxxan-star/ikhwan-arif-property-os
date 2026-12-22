import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink, MessagesSquare, Search, Sparkles } from "lucide-react";
import { DeleteWanted } from "@/components/deals/controls";
import { EmptyState, PageHeader, Pagination } from "@/components/shared/display";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { reqText, REQ_LABEL, type Criteria } from "@/lib/buyer";
import { formatDate } from "@/lib/format";
import { likePattern, pageOf, param, type Params } from "@/lib/queries";
import { requireUser } from "@/lib/supabase/server";
import { criteriaSchema } from "@/lib/validation";

export const metadata: Metadata = { title: "WTB Posts" };
const SIZE = 30;

export default async function WantedPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams, page = pageOf(params), q = param(params, "q").slice(0, 100), txn = param(params, "txn");
  const { supabase } = await requireUser();
  let query = supabase.from("wanted_posts").select("id, message, criteria, agent_phone, source_channel, source_url, posted_on, matchable", { count: "exact" });
  if (q) for (const word of q.split(/\s+/).slice(0, 6)) query = query.ilike("message", likePattern(word));
  if (txn === "For Sale" || txn === "For Rent") query = query.eq("txn", txn);
  const { data, error, count } = await query.order("posted_on", { ascending: false, nullsFirst: false }).order("id").range((page - 1) * SIZE, page * SIZE - 1);
  if (error && error.code !== "PGRST103") throw new Error(error.message);
  const total = count ?? 0;
  return (
    <>
      <PageHeader title="WTB Posts" description={<>What other agents&apos; buyers are looking for. Your own buyers are under <Link href="/leads" className="text-brand hover:underline">WTB Leads</Link>.</>} />
      <form className="mb-5 flex flex-wrap gap-2" role="search">
        <div className="relative min-w-52 flex-1"><Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" /><Input name="q" defaultValue={q} maxLength={100} aria-label="Search WTB posts" placeholder="Search by area, type or any word" className="bg-card pl-9" /></div>
        <NativeSelect name="txn" defaultValue={txn} aria-label="Buy or rent" className="bg-card"><option value="">Buy or rent</option><option value="For Sale">Want to buy</option><option value="For Rent">Want to rent</option></NativeSelect>
        <Button type="submit" variant="outline" className="bg-card">Search</Button>
      </form>
      {data?.length ? <>
        <p className="mb-3 text-sm text-muted-foreground">{total.toLocaleString()} {total === 1 ? "post" : "posts"}</p>
        <ul className="grid gap-4 lg:grid-cols-2">{data.map((w) => {
          const c = criteriaSchema.safeParse(w.criteria);
          return (
            <li key={w.id} className="flex min-w-0 flex-col rounded-xl border bg-card p-5">
              {c.success && <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">{(c.data as Criteria).reqs.map((r) => <div key={r.key} className="contents"><dt className="text-muted-foreground">{REQ_LABEL[r.key]}</dt><dd className="min-w-0 font-medium break-words">{reqText(r)}{r.level === "prefer" && <span className="font-normal text-muted-foreground"> (preferred)</span>}</dd></div>)}</dl>}
              <details className="mt-3 text-sm"><summary className="cursor-pointer text-muted-foreground">Read the whole post</summary><p className="mt-2 break-words whitespace-pre-line">{w.message}</p></details>
              <p className="mt-3 text-[13px] text-muted-foreground">{w.source_url ? <a href={w.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-brand hover:underline">{w.source_channel ?? "Original message"}<ExternalLink className="size-3" /></a> : w.source_channel}{w.posted_on && `, ${formatDate(w.posted_on)}`}, {w.agent_phone ?? "phone not stated"}</p>
              {!w.matchable && <p className="mt-1 text-[13px] text-warn">Too little detail to match by itself: it needs a place, and a budget or type.</p>}
              <div className="mt-auto flex flex-wrap gap-2 pt-4"><Button size="sm" variant="outline" asChild><Link href={`/matching?wanted=${w.id}`}><Sparkles />Find listings</Link></Button><DeleteWanted id={w.id} /></div>
            </li>
          );
        })}</ul>
      </> : <EmptyState icon={MessagesSquare} title={q || txn ? "No post matches this search" : "No WTB posts yet"} description={q || txn ? "Try fewer words." : "They are picked out by themselves when you import a Telegram export."}>{!q && !txn && <Button asChild><Link href="/master/telegram#export">Import from Telegram</Link></Button>}</EmptyState>}
      <Pagination page={page} count={total} size={SIZE} params={params} base="/wanted" />
    </>
  );
}
