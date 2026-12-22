import type { Metadata } from "next";
import { CopyCheck } from "lucide-react";
import { MATCH_COLUMNS, MatchCard, type MatchRow } from "@/components/master/match-card";
import { MatchButtons } from "@/components/master/matches";
import { EmptyState, PageHeader, Pagination, Panel } from "@/components/shared/display";
import { pageOf, type Params } from "@/lib/queries";
import { requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Duplicates" };
const SIZE = 20;
type Queue = { total: number; groups: { id: string; matches: { id: string; reasons: string[] }[] }[] };

export default async function DuplicatesPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const page = pageOf(params);
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("duplicate_queue", { p_limit: SIZE, p_offset: (page - 1) * SIZE });
  if (error) throw new Error(error.message);
  const q = data as unknown as Queue;
  const ids = [...new Set(q.groups.flatMap((g) => [g.id, ...g.matches.map((m) => m.id)]))];
  const found = ids.length ? await supabase.from("master_listings").select(MATCH_COLUMNS).in("id", ids) : { data: [], error: null };
  if (found.error) throw new Error(found.error.message);
  const rows = new Map((found.data as MatchRow[]).map((r) => [r.id, r]));
  return (
    <>
      <PageHeader title="Possible duplicates" description="Nothing is merged or deleted. Every agent and original message is kept." />
      {!q.groups.length ? <EmptyState icon={CopyCheck} title={page > 1 ? "Nothing more to check" : "No duplicates to check"} description="When two agents list what looks like the same property, both appear here." /> : (
        <>
          <p className="mb-4 rounded-lg bg-[#fdf3e0] px-4 py-3 text-sm text-[#6b4000]">Two units in one condominium can have the same size and price. Compare the floor, unit number or photos before choosing.</p>
          <ul className="space-y-4">
            {q.groups.map((g) => {
              const main = rows.get(g.id), matches = g.matches.filter((m) => rows.has(m.id));
              if (!main || !matches.length) return null;
              return (
                <li key={g.id}>
                  <Panel title={matches.length === 1 ? "Is this the same property?" : `Are these ${matches.length + 1} the same property?`} action={matches.length > 1 ? <MatchButtons listing={g.id} others={matches.map((m) => m.id)} /> : undefined}>
                    <MatchCard l={main} />
                    <ul className="mt-4 space-y-4 border-l-2 pl-4">
                      {matches.map((m) => <li key={m.id}><MatchCard l={rows.get(m.id)!} reasons={m.reasons}><MatchButtons listing={g.id} others={[m.id]} name={rows.get(m.id)!.code} /></MatchCard></li>)}
                    </ul>
                  </Panel>
                </li>
              );
            })}
          </ul>
          <Pagination page={page} count={q.total} size={SIZE} params={params} base="/master/duplicates" />
        </>
      )}
    </>
  );
}
