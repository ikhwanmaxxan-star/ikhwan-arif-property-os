import { Shell } from "@/components/shell";
import { requireUser } from "@/lib/supabase/server";

export default async function Layout({ children }: { children: React.ReactNode }) { await requireUser(); return <Shell>{children}</Shell>; }
