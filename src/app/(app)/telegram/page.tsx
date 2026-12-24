import type { Metadata } from "next";
import { LiveSearch } from "@/components/master/live-search";
import { PageHeader } from "@/components/shared/display";
import { param, type Params } from "@/lib/queries";
import { getProfile } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Telegram Search" };

export default async function TelegramSearchPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const profile = await getProfile();
  return (
    <>
      <PageHeader title="Telegram Search" description="Search the channels and groups you joined, then open the original post. Nothing is saved." />
      <LiveSearch scope={profile.is_owner ? "" : profile.id} initial={param(params, "q").slice(0, 200)} />
    </>
  );
}
