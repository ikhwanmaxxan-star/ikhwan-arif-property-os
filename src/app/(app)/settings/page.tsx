import type { Metadata } from "next";
import { NewPasswordForm } from "@/components/auth/password-forms";
import { DemoButton } from "@/components/layout/top-bar";
import { BackupButton } from "@/components/settings/backup";
import { RulesForm } from "@/components/grades/rules-form";
import { ClearDemo } from "@/components/settings/clear-demo";
import { AliasManager } from "@/components/master/controls";
import { WaTemplates } from "@/components/deals/controls";
import { ProfileForm } from "@/components/settings/profile-form";
import { DetailList, PageHeader, Panel } from "@/components/shared/display";
import { readRules } from "@/lib/grading";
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
        <Panel title="WhatsApp messages"><WaTemplates key={`${profile.wa_listing}|${profile.wa_buyer}`} listing={profile.wa_listing} buyer={profile.wa_buyer} /></Panel>
        <Panel title="Property grades"><RulesForm key={JSON.stringify(profile.grade_rules)} rules={readRules(profile.grade_rules)} changed={profile.grade_rules !== null} /></Panel>
        <Panel title="Demo Mode">
          <p className="mb-4 text-sm text-muted-foreground">Practise with fictional Malaysian listings and buyers. They are kept apart from your real records, which stay hidden until you return to Live Mode.</p>
          <div className="flex flex-wrap gap-2"><DemoButton on={!profile.demo_mode} label={profile.demo_mode ? "Switch to Live Mode" : "Turn on Demo Mode"} />{profile.demo_mode && <ClearDemo />}</div>
        </Panel>
        <Panel title="Backup">
          <p className="mb-4 text-sm text-muted-foreground">Save a copy of your listings, buyers, notes, assistant chats and market data on this device. Do it once a week, and keep the file private because it holds phone numbers. Download backup saves records only. ZIP with photos includes those records, originals, thumbnails and files still attached to submissions. Use a computer for large collections. Pause edits and uploads until the download finishes.</p>
          {profile.demo_mode ? <p className="text-sm">Return to Live Mode to back up your real records.</p> : <BackupButton />}
        </Panel>
        <Panel title="Account"><DetailList items={[["Email", profile.email], [profile.is_owner ? "Owner since" : "Member since", formatDate(profile.created_at)]]} /></Panel>
        <Panel title="Password"><div className="max-w-sm"><NewPasswordForm /></div></Panel>
      </div>
    </>
  );
}
