import { Head } from "@/components/display";
import { ProjectForm } from "@/components/project-form";
import { getOwners } from "@/lib/data";

export const metadata = { title: "Projek baru" };
export default async function Page() { return <><Head title="Projek baru" /><ProjectForm owners={await getOwners()} /></>; }
