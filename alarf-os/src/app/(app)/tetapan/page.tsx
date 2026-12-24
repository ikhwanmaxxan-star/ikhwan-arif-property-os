import { Head } from "@/components/display";
import { ExportButton } from "@/components/export-button";
import { SettingsForm } from "@/components/settings-form";
import { getSettings } from "@/lib/data";

export const metadata = { title: "Tetapan" };
export default async function Page() { return <><Head title="Tetapan" /><section className="panel mb-10 flex max-w-xl flex-wrap items-center justify-between gap-4 p-5 sm:p-6"><div className="min-w-0 flex-1 basis-60"><h2 className="font-semibold">Backup rekod</h2><p className="mt-1 text-sm text-dim">Semua projek, belanja, voucher, owner, staf dan payslip dalam satu fail Excel. Gambar, resit dan dokumen dimuat turun dari halaman setiap projek, di bahagian Backup fail.</p></div><ExportButton className="btn btn-main" /></section><SettingsForm s={await getSettings()} /></>; }
