import { Login } from "@/components/login";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Log masuk" };
export default async function Page({ searchParams }: { searchParams: Promise<{ ralat?: string }> }) {
  const { data: open } = await (await createClient()).rpc("is_registration_open");
  return <Login start={open ? "daftar" : "masuk"} notice={(await searchParams).ralat ? "Link itu dah tamat atau tak sah. Cuba lagi." : undefined} />;
}
