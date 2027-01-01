import { Suspense } from "react";
import Link from "next/link";
import { Bell, Send } from "lucide-react";
import { BottomNav, MobileNav, Sidebar } from "@/components/layout/nav";
import { ChannelWatch } from "@/components/master/own-channel";
import { QuickAdd } from "@/components/layout/quick-add";
import { DemoButton, QuickSearch, ThemeToggle } from "@/components/layout/top-bar";
import { getBuyerAlerts } from "@/lib/matching";
import { getProfile, requireUser } from "@/lib/supabase/server";

async function AlertBell() {
  const { supabase } = await requireUser(), [buyers, deals] = await Promise.all([getBuyerAlerts(), supabase.rpc("deal_alert_count")]);
  const n = buyers.length + (deals.data ?? 0);
  return <BellLink n={n} />;
}
const BellLink = ({ n }: { n: number }) => (
  <Link href="/alerts" title="Alerts" aria-label={n ? `Alerts, ${n} new` : "Alerts"} className="relative rounded-full p-2 text-muted-foreground hover:bg-accent hover:text-foreground max-lg:text-white/85 max-lg:hover:bg-white/15 max-lg:hover:text-white">
    <Bell className="size-4.5" />{n > 0 && <span className="absolute top-0.5 right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-gold px-1 text-[10px] font-bold text-gold-foreground">{n}</span>}
  </Link>
);

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { supabase } = await requireUser();
  const [profile, counts, bot, channel] = await Promise.all([getProfile(), supabase.rpc("task_counts"), supabase.from("telegram_bots").select("last_received_at").maybeSingle(), supabase.from("telegram_channels").select("id, read_at").eq("own", true).eq("status", "Allowed").maybeSingle()]);
  const c = counts.data as { today: number; overdue: number } | null;
  const nav = { name: profile.full_name || profile.email || "Account", owner: profile.is_owner, due: (c?.today ?? 0) + (c?.overdue ?? 0) };
  return (
    <div className="min-h-dvh transition-[padding] lg:pl-(--nav) print:pl-0">
      <Sidebar {...nav} />
      <div className="sticky top-0 z-20 flex h-14 items-center gap-1.5 border-b px-4 max-lg:border-transparent max-lg:glass-navy lg:glass-bar max-lg:text-white sm:gap-2 sm:px-6 lg:px-8 print:hidden">
        <MobileNav {...nav} />
        <Link href="/dashboard" className="text-base font-bold tracking-tight lg:hidden">Harta<span className="text-gold">OS</span></Link>
        <QuickSearch />
        <Link href="/master/telegram" title={bot.data ? "Your Telegram bot is connected" : "Telegram is not connected"} className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2.5 py-1.5 text-xs text-muted-foreground hover:bg-accent max-md:hidden">
          <span className={`size-2 rounded-full ${bot.data ? "bg-ok" : "bg-muted-foreground/40"}`} /><Send className="size-3.5" />{bot.data ? "Bot connected" : "Not connected"}
        </Link>
        <Suspense fallback={<BellLink n={0} />}><AlertBell /></Suspense>
        <ThemeToggle />
        <QuickAdd />
      </div>
      {profile.demo_mode && (
        <div role="status" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-b bg-warn-soft px-4 py-2 text-sm text-warn print:hidden">
          <span><b>Demo Mode.</b> Every listing, agent and buyer here is fictional. Anything you add now is a demo record too.</span>
          <DemoButton on={false} label="Go to Live Mode" />
        </div>
      )}
      <main className="mx-auto max-w-7xl px-4 pt-6 pb-24 sm:px-6 lg:px-8 lg:pb-10">{children}</main>
      {channel.data && !profile.demo_mode && <ChannelWatch id={channel.data.id} readAt={channel.data.read_at} scope={profile.is_owner ? "" : profile.id} />}
      <BottomNav />
    </div>
  );
}
