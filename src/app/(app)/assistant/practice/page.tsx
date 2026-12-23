import type { Metadata } from "next";
import { PracticeChat, TestSuite } from "@/components/assistant/practice";
import { PageHeader } from "@/components/shared/display";
import { aiReady } from "@/lib/assistant/ai";
import { promptVersion } from "@/lib/assistant/prompt";
import { SCENARIOS } from "@/lib/assistant/scenarios";
import { requireOwner } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Practice" };
export const maxDuration = 300; // one test is up to five turns

export default async function PracticePage() {
  const { supabase } = await requireOwner();
  const { data: s, error } = await supabase.from("assistant_settings").select("services, suite_version, suite_passed").maybeSingle();
  if (error) throw new Error(error.message);
  return (
    <>
      <PageHeader title="Practice" description={aiReady() ? "Try the assistant safely before any client meets it." : "The AI is not connected yet. See Settings."} />
      <div className="space-y-5">
        <PracticeChat />
        <TestSuite names={SCENARIOS.map((x) => x.name)} passed={s && s.suite_version === promptVersion(s.services) ? s.suite_passed : []} ready={aiReady() && Boolean(s)} />
        {!s && <p className="text-sm text-muted-foreground">Create the WhatsApp address under Settings first, so the results can be saved.</p>}
      </div>
    </>
  );
}
