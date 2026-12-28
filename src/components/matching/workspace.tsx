"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bookmark, BookmarkCheck, Check, CircleHelp, Columns3, Copy, Loader2, MessageCircle, SearchX, UserPlus, X } from "lucide-react";
import { toast } from "sonner";
import { ListingCard } from "@/components/master/listing-card";
import { EmptyState, Panel } from "@/components/shared/display";
import { FormErrors, TextField, useFormAction } from "@/components/shared/form";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { findMatches, markSeen, saveBuyer, setShortlist, type MatchResult, type MatchRow } from "@/lib/actions/matching";
import { parseBuyer, withStates, type Criteria } from "@/lib/buyer";
import { buyerSummary, COMPARE } from "@/lib/buyer-share";
import { whatsappUrl } from "@/lib/format";
import { cn } from "@/lib/utils";
import { HANDOVER, RequirementBox } from "./hero";
import { Requirements } from "./requirements";

type Lead = { id: string; name: string; phone: string; whatsapp: string | null };
const GROUPS = [
  ["excellent", "Excellent Matches", "Every mandatory requirement is met."],
  ["good", "Good Matches", "Every mandatory requirement is met, but some preferences are missing."],
  ["verify", "Needs Verification", "The listing does not state something mandatory. Ask the agent before you offer it."],
  ["alternative", "Alternative Options", "Close, but not what was asked. Each card says what is different."],
] as const;
const MARK = { yes: [Check, "text-ok"], no: [X, "text-bad"], unknown: [CircleHelp, "text-warn"] } as const;

export function MatchWorkspace({ lead, message: saved = "", criteria: start = null, shortlist = [], me, post }: { post?: boolean; lead?: Lead; message?: string; criteria?: Criteria | null; shortlist?: string[]; me: string }) {
  const router = useRouter();
  const [message, setMessage] = useState(saved);
  const [criteria, setCriteria] = useState<Criteria | null>(start);
  const [result, setResult] = useState<MatchResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [changed, setChanged] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [short, setShort] = useState(shortlist);
  const [dialog, setDialog] = useState<"save" | "compare" | null>(null);
  const [found, setFound] = useState({ name: "", phone: "", timeline: "", financing: "" });
  const { pending, errors, run } = useFormAction();
  const turn = useRef(0);

  /** Only the newest request may show its results. */
  async function search(c: Criteria) {
    const mine = ++turn.current;
    setCriteria(c); setBusy(true); setError("");
    try {
      const r = await findMatches(withStates(c));
      if (mine !== turn.current) return;
      if (r.ok) { setResult(r.data); setPicked((p) => p.filter((id) => r.data.rows.some((x) => x.id === id))); } else setError(r.error);
    } catch { if (mine === turn.current) setError("The search did not finish. Check your connection and try again."); }
    if (mine === turn.current) setBusy(false);
  }
  function read(text: string) {
    const { criteria: c, ...rest } = parseBuyer(text);
    setFound(rest); setChanged(true);
    if (!c.reqs.length) { toast.error("No requirement was recognised. Mention an area, budget or property type."); return; }
    void search(c);
  }
  useEffect(() => {
    const waiting = lead || post ? null : sessionStorage.getItem(HANDOVER);
    sessionStorage.removeItem(HANDOVER);
    // The first search has to wait for the browser: the pasted message only exists there
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (waiting) { setMessage(waiting); read(waiting); }
    else if (start) void search(start).then(() => { if (lead) void markSeen(lead.id); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const rows = result?.rows ?? [], chosen = rows.filter((r) => picked.includes(r.id));
  const text = () => buyerSummary(chosen, criteria?.txn ?? "For Sale", me);
  const toggleShort = (r: MatchRow) => {
    const on = !short.includes(r.id);
    run(() => setShortlist(lead!.id, r.id, on), () => { setShort((s) => (on ? [...s, r.id] : s.filter((x) => x !== r.id))); toast.success(on ? `Shortlisted for ${lead!.name}` : "Removed from shortlist"); });
  };
  const save = (name: string, phone: string) => run(() => saveBuyer(lead?.id ?? null, { name, phone, message, criteria: withStates(criteria!), timeline: found.timeline, financing: found.financing }), (r) => {
    setDialog(null); setChanged(false); toast.success(lead ? "Requirements saved" : `${name} added to WTB Leads`);
    if (!lead) router.push(`/matching?lead=${r.id}`); else router.refresh();
  });

  return (
    <div className="pb-16">
      <RequirementBox value={message} onChange={setMessage} onFind={() => read(message)} pending={busy} rows={criteria ? 3 : 5} />
      {result && rows.length > 0 && (
        <nav aria-label="Results" className="mt-4 flex flex-wrap gap-2 text-sm">{GROUPS.map(([key, title]) => {
          const n = rows.filter((r) => r.match.group === key).length;
          return n > 0 && <a key={key} href={`#${key}`} className={cn("rounded-full border bg-card px-3.5 py-2 font-medium transition-colors hover:bg-accent", (key === "excellent" || key === "good") && "border-brand/40 text-brand")}>{n} {title}</a>;
        })}</nav>
      )}
      {criteria && criteria.reqs.length > 0 && (
        <Panel className="mt-5" title={lead ? `What ${lead.name} wants` : "What the buyer wants"} bodyClass="px-5 pt-1 pb-5"
          action={!post && (changed || !lead) && <Button size="sm" disabled={pending} onClick={() => (lead ? save(lead.name, lead.phone) : setDialog("save"))}><UserPlus />{lead ? "Save changes" : "Save buyer"}</Button>}>
          <Requirements criteria={criteria} onChange={(c) => { setChanged(true); void search(c); }} />
        </Panel>
      )}
      {error && <p role="alert" className="mt-5 rounded-lg bg-bad-soft px-4 py-3 text-sm text-bad">{error}</p>}
      <div aria-busy={busy} className={cn("mt-6 transition-opacity", busy && result && "opacity-60")}>
        {busy && !result ? (
          <div role="status" aria-label="Finding matches" className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="h-96 animate-pulse rounded-xl bg-muted" />)}</div>
        ) : result && !rows.length ? <EmptyState icon={SearchX} title="No listing fits yet" description={post ? "Change a mandatory requirement to preferred, or come back when more listings are in." : "Change a mandatory requirement to preferred, or save the buyer and new listings will be checked for you."} />
        : GROUPS.map(([key, title, about]) => {
          const list = rows.filter((r) => r.match.group === key);
          if (!list.length) return null;
          return (
            <section key={key} id={key} className="mb-8 scroll-mt-20" aria-label={title}>
              <h2 className="text-lg font-bold tracking-tight">{title} <span className="font-medium text-muted-foreground">({list.length})</span></h2>
              <p className="mb-4 text-sm text-muted-foreground">{about}</p>
              <ul className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{list.map((r) => {
                const on = picked.includes(r.id), kept = short.includes(r.id);
                return (
                  <li key={r.id} data-code={r.code}>
                    <ListingCard r={r} badge={<span className={cn("rounded-full px-2.5 py-1 text-xs font-bold shadow-sm", key === "excellent" || key === "good" ? "bg-brand text-primary-foreground" : "bg-card text-foreground")}>{r.match.score}% match</span>}
                      footer={<>
                        {lead && <button type="button" disabled={pending} aria-pressed={kept} onClick={() => toggleShort(r)} className="relative z-10 inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-muted-foreground hover:bg-accent hover:text-foreground">{kept ? <BookmarkCheck className="size-4 text-brand" /> : <Bookmark className="size-4" />}{kept ? "Shortlisted" : "Shortlist"}</button>}
                        <label className="relative z-10 ml-auto inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg px-2.5 text-[13px] font-medium hover:bg-accent"><input type="checkbox" className="size-4 accent-(--brand)" checked={on} onChange={() => setPicked((p) => (on ? p.filter((x) => x !== r.id) : [...p, r.id]))} />Select</label>
                      </>}>
                      <ul className="space-y-1 rounded-lg bg-muted/60 p-3 text-[13px]">
                        {r.match.relaxed.length > 0 && <li className="font-medium text-warn">Not met: {r.match.relaxed.join(", ")}</li>}
                        {r.match.lines.map((l) => { const [Icon, tone] = MARK[l.state]; return <li key={l.text} className="flex items-start gap-1.5"><Icon className={cn("mt-0.5 size-3.5 shrink-0", tone)} /><span className="sr-only">{l.state === "yes" ? "Yes:" : l.state === "no" ? "No:" : "Unknown:"}</span>{l.text}</li>; })}
                      </ul>
                    </ListingCard>
                  </li>
                );
              })}</ul>
            </section>
          );
        })}
        {result && Object.values(result.totals).some((n) => n! > 60) && <p className="text-sm text-muted-foreground">Only the 60 closest listings of each kind are shown. Add a requirement to narrow the list.</p>}
      </div>

      {chosen.length > 0 && (
        <div className="fixed inset-x-3 bottom-17 z-30 mx-auto flex w-fit max-w-full flex-wrap items-center justify-center gap-2 rounded-2xl border glass-bar p-2 pl-4 shadow-lg lg:bottom-5">
          <span className="text-sm font-medium" role="status">{chosen.length} selected</span>
          <Button size="sm" variant="ghost" disabled={chosen.length < 2 || chosen.length > 5} title={chosen.length > 5 ? "Compare up to 5" : undefined} onClick={() => setDialog("compare")}><Columns3 />Compare</Button>
          <Button size="sm" variant="ghost" onClick={async () => { try { await navigator.clipboard.writeText(text()); toast.success("Copied. Agent details are left out."); } catch { toast.error("Your browser did not allow copying."); } }}><Copy />Copy for buyer</Button>
          <Button size="sm" className="bg-brand hover:bg-brand/90" asChild><a href={lead ? whatsappUrl(lead.whatsapp || lead.phone, text()) : `https://wa.me/?text=${encodeURIComponent(text())}`} target="_blank" rel="noopener noreferrer"><MessageCircle />WhatsApp</a></Button>
          <button type="button" aria-label="Clear selection" className="rounded-md p-1.5 text-muted-foreground hover:bg-accent" onClick={() => setPicked([])}><X className="size-4" /></button>
        </div>
      )}

      <Dialog open={dialog === "save"} onOpenChange={(o) => setDialog(o ? "save" : null)}>
        <DialogContent>
          <form noValidate onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); save(String(f.get("name")), String(f.get("phone"))); }}>
            <DialogHeader><DialogTitle>Save this buyer</DialogTitle><DialogDescription>New listings are checked against these requirements, and you are told when one fits.</DialogDescription></DialogHeader>
            <FormErrors errors={errors}><div className="my-5 space-y-4">
              <TextField name="name" label="Name" required defaultValue={found.name} autoComplete="off" />
              <TextField name="phone" label="Phone number" type="tel" required defaultValue={found.phone} autoComplete="off" />
            </div></FormErrors>
            <DialogFooter><Button type="submit" disabled={pending}>{pending && <Loader2 className="animate-spin" />}Save buyer</Button></DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <Dialog open={dialog === "compare" && chosen.length > 1} onOpenChange={(o) => setDialog(o ? "compare" : null)}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-5xl">
          <DialogHeader><DialogTitle>Compare properties</DialogTitle><DialogDescription>The strongest value in each row is highlighted.</DialogDescription></DialogHeader>
          <div className="overflow-x-auto"><table className="w-full min-w-xl text-left text-sm">
            <thead><tr><th className="w-28" />{chosen.map((r) => <th key={r.id} className="min-w-36 p-2 align-bottom font-semibold"><Link href={`/master/${r.id}`} className="hover:underline">{r.title}</Link></th>)}</tr></thead>
            <tbody className="divide-y border-t">{COMPARE.map(({ label, show, value, best }) => {
              const nums = chosen.map((r) => value?.(r, criteria!.txn) ?? null), known = nums.filter((n) => n != null), top = known.length > 1 && new Set(known).size > 1 ? Math[best ?? "max"](...known) : null;
              return <tr key={label}><th scope="row" className="py-2 pr-2 font-normal text-muted-foreground">{label}</th>{chosen.map((r, i) => <td key={r.id} className={cn("p-2 tabular-nums", top !== null && nums[i] === top && "bg-ok-soft font-semibold text-ok")}>{show(r, criteria!.txn) || "Unknown"}</td>)}</tr>;
            })}</tbody>
          </table></div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
