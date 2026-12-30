import { Head } from "@/components/display";
import { ProjectForm } from "@/components/project-form";
import { readDraft } from "@/lib/deal";
import { getOwners, getPeople } from "@/lib/data";

export const metadata = { title: "New project" };
export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) { return <><Head title="New project" /><ProjectForm owners={await getOwners()} people={await getPeople()} draft={readDraft(await searchParams)} /></>; }
