import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { MessageCircle, Phone } from "lucide-react";
import { AgentNote, AskAgent, type DueListing } from "@/components/master/matches";
import { DetailList, PageHeader, Panel } from "@/components/shared/display";
import { Button } from "@/components/ui/button";
import { formatDateTime, whatsappUrl } from "@/lib/format";
import { getProfile, requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Agent" };
const COLUMNS = "id, code, title, project_name, area, city, state, transaction_type, asking_price, rental_price, availability, asked_at, verified_at";

export default async function AgentPage({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!/^\d{6,15}$/.test(key)) notFound();
  const { supabase } = await requireUser();
  const stale = new Date(new Date().getTime() - 14 * 864e5).toISOString();
  const mine = () => supabase.from("master_listings").select(COLUMNS, { count: "exact" }).eq("agent_key", key).is("property_id", null).eq("archived", false);
  const [who, all, due, asked, note, me] = await Promise.all([
    supabase.from("master_listings").select("agent_name, agency_name, agent_ren, agent_phone").eq("agent_key", key).is("property_id", null).order("agent_name", { nullsFirst: false }).order("listed_on", { ascending: false }).limit(1).maybeSingle(),
    mine().limit(1),
    mine().or(`availability.in.("Unverified","Recheck Required"),and(availability.in.("Available","Reserved"),verified_at.lt.${stale})`).order("asked_at", { nullsFirst: true }).order("listed_on", { ascending: false }).limit(50),
    supabase.from("master_listings").select("asked_at").eq("agent_key", key).not("asked_at", "is", null).order("asked_at", { ascending: false }).limit(1).maybeSingle(),
    supabase.from("agents").select("note").eq("phone_key", key).maybeSingle(),
    getProfile(),
  ]);
  const error = [who, all, due, asked, note].find((r) => r.error)?.error;
  if (error) throw new Error(error.message);
  const a = who.data;
  if (!a?.agent_phone) notFound();
  return (
    <>
      <PageHeader title={a.agent_name ?? a.agent_phone} description={a.agency_name}>
        <Button asChild variant="outline" className="bg-card"><a href={`tel:${a.agent_phone}`}><Phone />Call</a></Button>
        <Button asChild variant="outline" className="bg-card"><a href={whatsappUrl(a.agent_phone)} target="_blank" rel="noopener noreferrer"><MessageCircle />WhatsApp</a></Button>
        <Button asChild><Link href={`/master?agent=${key}`}>View {(all.count ?? 0).toLocaleString()} {all.count === 1 ? "listing" : "listings"}</Link></Button>
      </PageHeader>
      <div className="grid gap-5 lg:grid-cols-3">
        <Panel title="To verify" className="min-w-0 lg:col-span-2">
          {due.data!.length ? <AskAgent phone={a.agent_phone} me={me} listings={due.data as DueListing[]} /> : <p className="text-sm text-muted-foreground">Everything from this agent was checked in the last 14 days.</p>}
          {(due.count ?? 0) > 50 && <p className="mt-3 text-[13px] text-muted-foreground">Showing 50 of {due.count!.toLocaleString()}.</p>}
        </Panel>
        <div className="min-w-0 space-y-5">
          <Panel title="Contact"><DetailList items={[["Phone", a.agent_phone], ["REN", a.agent_ren], ["Agency", a.agency_name], ["Last asked", asked.data?.asked_at ? formatDateTime(asked.data.asked_at) : "Never"]]} /></Panel>
          <Panel title="Notes"><AgentNote agentKey={key} note={note.data?.note ?? ""} /></Panel>
        </div>
      </div>
    </>
  );
}
