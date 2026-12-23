import { Login } from "@/components/login";
import { requireUser } from "@/lib/supabase/server";

export const metadata = { title: "Kata laluan baru" };
export default async function Page() { await requireUser(); return <Login start="reset" />; }
