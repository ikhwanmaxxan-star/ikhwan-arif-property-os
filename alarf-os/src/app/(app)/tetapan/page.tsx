import { Head } from "@/components/display";
import { SettingsForm } from "@/components/settings-form";
import { getSettings } from "@/lib/data";

export const metadata = { title: "Tetapan" };
export default async function Page() { return <><Head title="Tetapan" /><SettingsForm s={await getSettings()} /></>; }
