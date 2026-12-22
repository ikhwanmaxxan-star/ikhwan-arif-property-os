import type { Metadata } from "next";
import Link from "next/link";
import { Contact, Search } from "lucide-react";
import { EmptyState, PageHeader, Pagination, StatusBadge } from "@/components/shared/display";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { relativeDay } from "@/lib/format";
import { pageOf, param, type Params } from "@/lib/queries";
import { requireUser } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Agents" };
const SIZE = 50;
type Agent = { key: string; name: string | null; agency: string | null; ren: string | null; phone: string; listings: number; due: number; waiting: number; asked_at: string | null };

export default async function AgentsPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const q = param(params, "q").slice(0, 100), due = Boolean(param(params, "due")), page = pageOf(params);
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("agent_list", { p_query: q, p_due: due, p_limit: SIZE, p_offset: (page - 1) * SIZE });
  if (error) throw new Error(error.message);
  const { total, rows } = data as unknown as { total: number; rows: Agent[] };
  const tab = (on: boolean) => { const u = new URLSearchParams(q ? { q } : {}); if (on) u.set("due", "1"); return `/master/agents?${u}`; };
  return (
    <>
      <PageHeader title="Agents" description="Made from the phone numbers in your Master List. Open one to ask about several listings in one message." />
      <form className="flex max-w-lg gap-2">
        {due && <input type="hidden" name="due" value="1" />}
        <Input name="q" defaultValue={q} aria-label="Search agents" placeholder="Name, agency or phone" className="bg-card" maxLength={100} />
        <Button type="submit" variant="outline" className="bg-card"><Search />Search</Button>
      </form>
      <nav aria-label="Agent groups" className="mt-4 mb-4 flex gap-1 border-b">
        {([[false, "All"], [true, "To verify"]] as const).map(([on, label]) => <Link key={label} href={tab(on)} aria-current={due === on ? "page" : undefined} className={cn("border-b-2 border-transparent px-3 py-2 text-sm text-muted-foreground hover:text-foreground", due === on && "border-brand font-medium text-foreground")}>{label}</Link>)}
      </nav>
      {!rows.length ? <EmptyState icon={Contact} title={q || due ? "No agents match" : "No agents yet"} description={q || due ? "Try a shorter name, or the last digits of the phone number." : "Agents appear when a listing has a phone number."} /> : (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
          {rows.map((a) => (
            <li key={a.key} className="relative flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 text-sm hover:bg-accent/60">
              <div className="min-w-0">
                <Link href={`/master/agents/${a.key}`} className="block truncate font-medium after:absolute after:inset-0">{a.name ?? a.phone}</Link>
                <p className="text-[13px] text-muted-foreground">{[a.agency, a.ren, a.name && a.phone].filter(Boolean).join(" · ")}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted-foreground">
                <span>{a.listings.toLocaleString()} {a.listings === 1 ? "listing" : "listings"}{a.asked_at && `, asked ${relativeDay(a.asked_at).toLowerCase()}`}</span>
                {a.waiting > 0 && <StatusBadge value={`${a.waiting} waiting`} />}
                {a.due > 0 && <StatusBadge value={`${a.due} to verify`} className="bg-[#fdf3e0] text-[#855000]" />}
              </div>
            </li>
          ))}
        </ul>
      )}
      <Pagination page={page} count={total} size={SIZE} params={params} base="/master/agents" />
    </>
  );
}
