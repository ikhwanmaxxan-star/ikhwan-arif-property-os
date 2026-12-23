import { Shell } from "@/components/shell";
import { getSettings } from "@/lib/data";
import { requireUser } from "@/lib/supabase/server";

export default async function Layout({ children }: { children: React.ReactNode }) { await requireUser(); return <Shell company={(await getSettings()).company}>{children}</Shell>; }
