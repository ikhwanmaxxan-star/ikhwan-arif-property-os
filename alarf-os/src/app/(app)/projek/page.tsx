import Link from "next/link";
import { Calculator, Plus } from "lucide-react";
import { Empty, Head, ProjectCard } from "@/components/display";
import { getProjects } from "@/lib/data";

export const metadata = { title: "Projects" };
export default async function Page({ searchParams }: { searchParams: Promise<{ tapis?: string }> }) {
  const { tapis } = await searchParams, every = await getProjects(), all = every.filter((p) => !p.archived_at), away = every.filter((p) => p.archived_at);
  const sold = all.filter((p) => p.status === "Terjual"), open = all.filter((p) => p.status !== "Terjual");
  const list = tapis === "terjual" ? sold : tapis === "belum" ? open : tapis === "arkib" ? away : all;
  const add = <Link href="/projek/baru" className="btn btn-main"><Plus className="size-4" />New project</Link>;
  const tab = (key: string | undefined, label: string, n: number) => <Link href={key ? `/projek?tapis=${key}` : "/projek"} aria-current={tapis === key ? "page" : undefined} className="chip">{label} <span className="num ml-1.5 text-dim">{n}</span></Link>;
  return (
    <>
      <Head title="Projects"><div className="flex flex-wrap gap-2"><Link href="/projek/kira" className="btn"><Calculator className="size-4" />Deal calculator</Link>{add}</div></Head>
      <nav aria-label="Filter projects" className="-mx-1 mb-5 flex gap-1 overflow-x-auto px-1">{tab(undefined, "All", all.length)}{tab("belum", "Unsold", open.length)}{tab("terjual", "Sold", sold.length)}{(away.length > 0 || tapis === "arkib") && tab("arkib", "Archived", away.length)}</nav>
      {list.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{list.map((p) => <ProjectCard key={p.id} p={p} />)}</div>
        : <Empty title={every.length ? "No projects here" : "No projects yet"} text={tapis === "terjual" ? "A project moves here when its status changes to Sold." : "Add the house you just made a deal on to start recording."}>{!every.length && add}</Empty>}
    </>
  );
}
