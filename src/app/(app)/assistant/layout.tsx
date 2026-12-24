import { AssistantTabs, ModeSwitch } from "@/components/assistant/controls";
import { requireOwner } from "@/lib/supabase/server";

export default async function AssistantLayout({ children }: { children: React.ReactNode }) {
  const { supabase } = await requireOwner();
  const { data } = await supabase.from("assistant_settings").select("mode").maybeSingle();
  return (
    <>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b pb-4"><AssistantTabs /><ModeSwitch mode={data?.mode ?? "Off"} /></div>
      {children}
    </>
  );
}
