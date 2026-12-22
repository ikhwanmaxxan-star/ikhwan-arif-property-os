import type { Metadata } from "next";
import Link from "next/link";
import { FlaskConical } from "lucide-react";
import { ImportWizard, UndoImport } from "@/components/master/import-wizard";
import type { MasterOptions } from "@/components/master/master-filters";
import { DemoButton } from "@/components/layout/top-bar";
import { EmptyState, PageHeader, Panel } from "@/components/shared/display";
import { formatDateTime } from "@/lib/format";
import { getProfile, requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Import listings" };

export default async function ImportPage() {
  const { supabase } = await requireUser();
  if ((await getProfile()).demo_mode) return (
    <><PageHeader title="Import listings" /><EmptyState icon={FlaskConical} title="Import works in Live Mode" description="Your real listings are kept apart from the fictional ones."><DemoButton on={false} label="Switch to Live Mode" /></EmptyState></>
  );
  const [options, jobs] = await Promise.all([
    supabase.rpc("master_filter_options"),
    supabase.from("import_jobs").select("*").not("kind", "in", "(Telegram,Submission,\"Market Data\")").order("created_at", { ascending: false }).limit(30),
  ]);
  if (jobs.error) throw new Error(jobs.error.message);
  return (
    <>
      <PageHeader title="Import listings" description="Files are read on your own device. Repeated listings are recognised, so you can import an updated file again." />
      <p className="mb-5 rounded-xl border bg-card px-5 py-3 text-sm">Exported a whole channel from Telegram Desktop? <Link href="/master/telegram#export" className="font-medium text-brand hover:underline">Import it under Telegram Sources</Link>.</p>
      <ImportWizard sources={(options.data as unknown as MasterOptions | null)?.sources ?? []} />
      {jobs.data.length > 0 && (
        <Panel title="Past imports" className="mt-5">
          <ul className="divide-y">
            {jobs.data.map((j) => (
              <li key={j.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-3 text-sm first:pt-0 last:pb-0">
                <div className="min-w-0"><Link href={`/master?import=${j.id}`} className="block truncate font-medium hover:underline">{j.file_name}</Link>
                  <p className="text-[13px] text-muted-foreground">{[formatDateTime(j.created_at), j.source_channel, j.status === "Cancelled" && "stopped early", `${j.added.toLocaleString()} added`, j.wanted > 0 && `${j.wanted.toLocaleString()} WTB posts`, j.updated > 0 && `${j.updated.toLocaleString()} prices updated`, j.repeated > 0 && `${j.repeated.toLocaleString()} repeated`, j.failed > 0 && `${j.failed.toLocaleString()} not accepted`].filter(Boolean).join(" · ")}</p></div>
                <UndoImport id={j.id} name={j.file_name} added={j.added} />
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}
