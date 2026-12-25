import { Login } from "@/components/login";
import { requireUser } from "@/lib/supabase/server";

export const metadata = { title: "New password" };
export default async function Page() { await requireUser(); return <Login start="reset" />; }
