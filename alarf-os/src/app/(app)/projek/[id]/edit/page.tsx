import { notFound } from "next/navigation";
import { Head } from "@/components/display";
import { ProjectForm } from "@/components/project-form";
import { getOwners, getProject } from "@/lib/data";

export const metadata = { title: "Edit projek" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const [d, owners] = await Promise.all([getProject((await params).id), getOwners()]);
  if (!d) notFound();
  return <><Head title={`Edit Projek ${d.project.no}`} /><ProjectForm owners={owners} project={d.project} /></>;
}
