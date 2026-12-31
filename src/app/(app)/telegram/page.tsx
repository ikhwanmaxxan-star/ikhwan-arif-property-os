import type { Metadata } from "next";
import { LiveSearch } from "@/components/master/live-search";
import { PageHeader } from "@/components/shared/display";
import { param, type Params } from "@/lib/queries";
import { keptDeals } from "@/lib/deals";
import { readRules } from "@/lib/grading";
import { uuid } from "@/lib/validation";
import { getProfile } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Telegram Search" };

export default async function TelegramSearchPage({ searchParams }: { searchParams: Promise<Params> }) {
  const params = await searchParams;
  const open = param(params, "deal"), [profile, kept] = await Promise.all([getProfile(), keptDeals(uuid.safeParse(open).success ? open : undefined)]);
  return (
    <>
      <PageHeader title="Telegram Search" description="Search the channels and groups you joined, graded against real sales and other ads. The app keeps the link, facts and grade of each ad, not its text." />
      <LiveSearch rules={readRules(profile.grade_rules)} kept={kept} open={open || undefined} scope={profile.is_owner ? "" : profile.id} initial={param(params, "q").slice(0, 200)} />
    </>
  );
}
