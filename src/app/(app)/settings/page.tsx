import type { Metadata } from "next";
import { NewPasswordForm } from "@/components/auth/password-forms";
import { AliasManager } from "@/components/master/controls";
import { ProfileForm } from "@/components/settings/profile-form";
import { DetailList, PageHeader, Panel } from "@/components/shared/display";
import { formatDate } from "@/lib/format";
import { getProfile, requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const { supabase } = await requireUser();
  const [profile, aliases] = await Promise.all([getProfile(), supabase.from("search_aliases").select("id, alias, meaning").order("alias")]);
  return (
    <>
      <PageHeader title="Settings" />
      <div className="max-w-3xl space-y-5">
        <Panel title="Profile"><ProfileForm profile={profile} /></Panel>
        <Panel title="Search short forms"><AliasManager aliases={aliases.data ?? []} /></Panel>
        <Panel title="Account"><DetailList items={[["Email", profile.email], ["Owner since", formatDate(profile.created_at)]]} /></Panel>
        <Panel title="Password"><div className="max-w-sm"><NewPasswordForm /></div></Panel>
      </div>
    </>
  );
}
