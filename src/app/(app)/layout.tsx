import { MobileNav, Sidebar } from "@/components/layout/nav";
import { QuickAdd } from "@/components/layout/quick-add";
import { getProfile, requireUser } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase } = await requireUser();
  const [profile, counts] = await Promise.all([getProfile(), supabase.rpc("task_counts")]);
  const c = counts.data as { today: number; overdue: number } | null;
  const nav = { name: profile.full_name || profile.email || "Account", due: (c?.today ?? 0) + (c?.overdue ?? 0) };
  return (
    <div className="min-h-dvh lg:pl-60 print:pl-0">
      <Sidebar {...nav} />
      <div className="sticky top-0 z-20 flex h-14 items-center justify-between border-b bg-background/95 px-4 backdrop-blur sm:px-6 lg:justify-end lg:px-8 print:hidden">
        <MobileNav {...nav} />
        <span className="text-sm font-semibold lg:hidden">Property OS</span>
        <QuickAdd />
      </div>
      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">{children}</main>
    </div>
  );
}
