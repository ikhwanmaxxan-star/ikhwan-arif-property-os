import type { Metadata } from "next";
import { CancelInvite, InviteForm, MemberActions } from "@/components/team/controls";
import { PageHeader, Panel, StatusBadge } from "@/components/shared/display";
import { formatDate, formatDateTime } from "@/lib/format";
import { requireOwner } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Team" };

export default async function TeamPage() {
  const { supabase } = await requireOwner();
  const [members, invites] = await Promise.all([
    supabase.rpc("team_members"),
    supabase.from("team_invites").select("id, email, expires_at").is("used_at", null).is("member_id", null).gt("expires_at", new Date().toISOString()).order("created_at", { ascending: false }),
  ]);
  const failed = members.error ?? invites.error;
  if (failed) throw new Error(failed.message);
  return (
    <>
      <PageHeader title="Team" description="Each member signs in with their own email and connects their own Telegram." />
      <div className="max-w-3xl space-y-5">
        <Panel title="Invite a member"><InviteForm /></Panel>
        <Panel title="Members">
          {!members.data!.length && <p className="text-sm text-muted-foreground">No members yet.</p>}
          <ul className="divide-y">
            {members.data!.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3 py-3 text-sm first:pt-0 last:pb-0">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 font-medium">{m.full_name || m.email}{m.paused && <StatusBadge value="Paused" />}</p>
                  <p className="text-[13px] break-all text-muted-foreground">{m.email}</p>
                  <p className="text-[13px] text-muted-foreground">Joined {formatDate(m.joined)}{m.last_sign_in && `, last sign-in ${formatDateTime(m.last_sign_in)}`}</p>
                </div>
                <MemberActions id={m.id} name={m.full_name || m.email} paused={m.paused} />
              </li>
            ))}
          </ul>
        </Panel>
        {invites.data!.length > 0 && (
          <Panel title="Waiting to join">
            <ul className="divide-y">
              {invites.data!.map((i) => (
                <li key={i.id} className="flex items-center justify-between gap-4 py-2.5 text-sm first:pt-0 last:pb-0"><div className="min-w-0"><p className="font-medium break-all">{i.email}</p><p className="text-[13px] text-muted-foreground">Link ends {formatDate(i.expires_at)}</p></div><CancelInvite id={i.id} /></li>
              ))}
            </ul>
          </Panel>
        )}
        <Panel title="What members can see">
          <ul className="list-disc space-y-1.5 pl-5 text-sm">
            <li>Members see only their own listings, buyers and tasks. They cannot see yours, and you cannot see theirs.</li>
            <li>Telegram Search uses each member&apos;s own Telegram account, in their own browser.</li>
            <li>The Owner Assistant stays with you, because it replies from your WhatsApp number.</li>
          </ul>
        </Panel>
      </div>
    </>
  );
}
