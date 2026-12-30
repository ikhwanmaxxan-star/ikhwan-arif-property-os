import { notFound } from "next/navigation";
import { Head } from "@/components/display";
import { ProjectForm } from "@/components/project-form";
import { getOwners, getProject } from "@/lib/data";

export const metadata = { title: "Edit project" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [d, owners] = await Promise.all([getProject((await params).id), getOwners()]);
  if (!d) notFound();
  return <><Head title={`Edit Project ${d.project.no}`} /><ProjectForm owners={owners} people={d.people} project={d.project} /></>;
}
