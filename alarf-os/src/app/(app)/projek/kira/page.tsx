import { DealCalculator } from "@/components/deal-calculator";
import { Head } from "@/components/display";

export const metadata = { title: "Deal calculator" };
export default function Page() { return <><Head title="Deal calculator" /><p className="-mt-3 mb-7 max-w-xl text-dim">Work out the highest net price to offer an owner before you sign. Nothing here is saved until you start a project.</p><DealCalculator /></>; }
