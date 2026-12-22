import type { Metadata } from "next";
import { TemplateEditor } from "@/components/advertising/ads";
import { PageHeader, Panel } from "@/components/shared/display";
import { isPlatform, PLACEHOLDERS } from "@/lib/ads";
import { param, type Params } from "@/lib/queries";
import { requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Ad templates" };

export default async function TemplatesPage({ searchParams }: { searchParams: Promise<Params> }) {
  const chosen = param(await searchParams, "platform");
  const { supabase } = await requireUser();
  const { data, error } = await supabase.from("ad_templates").select("platform, body");
  if (error) throw new Error(error.message);
  return (
    <>
      <PageHeader title="Ad templates" description="Used for every new ad. Lines with a missing fact are left out." />
      <div className="grid gap-5 lg:grid-cols-3">
        <Panel className="min-w-0 lg:col-span-2"><TemplateEditor saved={Object.fromEntries(data.map((t) => [t.platform, t.body]))} start={isPlatform(chosen) ? chosen : "Facebook"} /></Panel>
        <Panel title="Fields you can use" className="min-w-0">
          <dl className="space-y-1.5 text-[13px]">{PLACEHOLDERS.map(([k, d]) => <div key={k} className="flex justify-between gap-3"><dt className="font-mono">{`{${k}}`}</dt><dd className="text-right text-muted-foreground">{d}</dd></div>)}</dl>
        </Panel>
      </div>
    </>
  );
}
