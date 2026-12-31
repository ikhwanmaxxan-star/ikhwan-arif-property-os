import { Head } from "@/components/display";
import { ExportButton } from "@/components/export-button";
import { FullBackup } from "@/components/full-backup";
import { SettingsForm } from "@/components/settings-form";
import { getSettings } from "@/lib/data";

export const metadata = { title: "Settings" };
export default async function Page() {
  const s = await getSettings();
  return <><Head title="Settings" /><FullBackup last={s.last_backup} /><section className="panel mb-10 flex max-w-xl flex-wrap items-center justify-between gap-4 p-5 sm:p-6"><div className="min-w-0 flex-1 basis-60"><h2 className="font-semibold">Excel copy</h2><p className="mt-1 text-sm text-dim">For reading or your accountant. All projects, expenses, finance entries, company dates, vouchers, owners, staff and payslips in one Excel file. Finance receipts are downloaded from Finance. Photos, receipts and documents are downloaded from each project&apos;s page, under Back up files.</p></div><ExportButton className="btn btn-main" /></section><SettingsForm s={s} /></>;
}
