import type { Metadata } from "next";
import { NewPasswordForm } from "@/components/auth/password-forms";
import { ProfileForm } from "@/components/settings/profile-form";
import { DetailList, PageHeader, Panel } from "@/components/shared/display";
import { formatDate } from "@/lib/format";
import { getProfile } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  const profile = await getProfile();
  return (
    <>
      <PageHeader title="Settings" />
      <div className="max-w-3xl space-y-5">
        <Panel title="Profile"><ProfileForm profile={profile} /></Panel>
        <Panel title="Account"><DetailList items={[["Email", profile.email], ["Owner since", formatDate(profile.created_at)]]} /></Panel>
        <Panel title="Password"><div className="max-w-sm"><NewPasswordForm /></div></Panel>
      </div>
    </>
  );
}
