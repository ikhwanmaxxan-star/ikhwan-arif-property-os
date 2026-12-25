import { Head } from "@/components/display";
import { ProjectForm } from "@/components/project-form";
import { getOwners } from "@/lib/data";

export const metadata = { title: "New project" };
export default async function Page() { return <><Head title="New project" /><ProjectForm owners={await getOwners()} /></>; }
