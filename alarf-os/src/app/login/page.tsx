import { Login } from "@/components/login";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Log in" };
export default async function Page({ searchParams }: { searchParams: Promise<{ ralat?: string }> }) {
  const { data: open } = await (await createClient()).rpc("is_registration_open");
  return <Login start={open ? "daftar" : "masuk"} notice={(await searchParams).ralat ? "That link has expired or is not valid. Try again." : undefined} />;
}
