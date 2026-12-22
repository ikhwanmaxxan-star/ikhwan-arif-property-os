import type { Metadata } from "next";
import Link from "next/link";
import { CheckSquare, Plus } from "lucide-react";
import { EmptyState, PageHeader, Pagination, Panel } from "@/components/shared/display";
import { TaskDialog } from "@/components/tasks/task-dialog";
import { TaskItem } from "@/components/tasks/task-item";
import { Button } from "@/components/ui/button";
import { isoDay } from "@/lib/format";
import { asTasks, PAGE_SIZE, pageOf, param, type Params } from "@/lib/queries";
import { requireUser } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Follow-Up Tasks" };
const VIEWS = [["today", "Today", "Nothing due today"], ["overdue", "Overdue", "Nothing overdue"], ["upcoming", "Upcoming", "Nothing coming up"], ["completed", "Completed", "No completed follow-ups yet"]] as const;

export default async function TasksPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const view = VIEWS.find(([v]) => v === param(params, "view")) ?? VIEWS[0];
  const page = pageOf(params);
  const { supabase } = await requireUser();
  let q = supabase.from("follow_up_tasks_view").select("*");
  if (view[0] === "today") q = q.eq("effective_status", "Pending").eq("due_date", isoDay()).order("due_at");
  if (view[0] === "upcoming") q = q.eq("effective_status", "Pending").gt("due_date", isoDay()).order("due_at");
  if (view[0] === "overdue") q = q.eq("effective_status", "Overdue").order("due_at");
  if (view[0] === "completed") q = q.eq("status", "Completed").order("completed_at", { ascending: false });
  const [counts, list] = await Promise.all([supabase.rpc("task_counts"), q.order("id").range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)]);
  if (counts.error || list.error) throw new Error((counts.error ?? list.error)?.message);
  const c = counts.data as Record<string, number>;
  const rows = asTasks(list.data);
  const add = <TaskDialog trigger={<Button><Plus />Add follow-up</Button>} />;
  return (
    <>
      <PageHeader title="Follow-Up Tasks" description="Stay on top of every owner, buyer and tenant.">{add}</PageHeader>
      <nav aria-label="Task lists" className="mb-4 flex gap-1 overflow-x-auto border-b">
        {VIEWS.map(([v, label]) => (
          <Link key={v} href={`/tasks?view=${v}`} aria-current={view[0] === v ? "page" : undefined} className={cn("-mb-px flex items-center gap-2 border-b-2 border-transparent px-3 py-2.5 text-sm whitespace-nowrap text-muted-foreground hover:text-foreground", view[0] === v && "border-primary font-medium text-foreground")}>
            {label}<span className={cn("rounded bg-secondary px-1.5 text-xs tabular-nums", v === "overdue" && c.overdue > 0 && "bg-[#fdecea] text-[#9f1f15]")}>{c[v]}</span>
          </Link>
        ))}
      </nav>
      {rows.length ? <Panel bodyClass="px-5 py-1"><ul className="divide-y">{rows.map((t) => <TaskItem key={t.id} task={t} />)}</ul></Panel>
        : <EmptyState icon={CheckSquare} title={view[2]} description={view[0] === "completed" ? undefined : "Add a follow-up to set a reminder for yourself."} />}
      <Pagination page={page} count={c[view[0]]} size={PAGE_SIZE} params={params} base="/tasks" />
    </>
  );
}
