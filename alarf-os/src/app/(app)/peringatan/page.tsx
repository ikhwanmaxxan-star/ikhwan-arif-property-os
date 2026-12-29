import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Empty, Head } from "@/components/display";
import { NoReceipt, PhoneReminders } from "@/components/reminders";
import { today } from "@/lib/calc";
import { getReminderData } from "@/lib/data";
import { reminders } from "@/lib/reminders";

export const metadata = { title: "Reminders" };
export default async function Page() {
  const d = await getReminderData(), groups = reminders(d, today());
  return (
    <>
      <Head title="Reminders" />
      <div className="grid gap-8">
        <PhoneReminders />
        {!d.today && <p className="text-dim">Nothing has been recorded today. If you spent anything, add it in a project or in <Link href="/kewangan" className="text-ink underline underline-offset-4">Finance</Link>.</p>}
        {groups.length ? groups.map((g) => (
          <section key={g.name} aria-label={g.name}><h2 className="mb-3 text-xl font-semibold">{g.name} <span className="num ml-1 font-normal text-dim">{g.items.length}</span></h2>
            <ul className="panel divide-y divide-line px-4 sm:px-6">{g.items.map((x, i) => <li key={x.receipt?.id ?? i} className="flex items-center gap-3 py-2"><Link href={x.href} className="group flex min-h-12 min-w-0 flex-1 items-center gap-3"><span className="min-w-0 flex-1"><span className="block font-medium break-words group-hover:underline group-hover:underline-offset-4">{x.title}</span><span className="block text-sm break-words text-dim">{x.note}</span></span>{!x.receipt && <ChevronRight className="size-5 shrink-0 text-dim" />}</Link>{x.receipt && <NoReceipt of={x.receipt} />}</li>)}</ul></section>
        )) : <Empty title="Everything is keyed in" text="Missing receipts, payslips, loan instalments and prices show here." />}
      </div>
    </>
  );
}
