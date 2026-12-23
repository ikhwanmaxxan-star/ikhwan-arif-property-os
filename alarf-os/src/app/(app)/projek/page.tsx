import Link from "next/link";
import { Plus } from "lucide-react";
import { Empty, Head, ProjectCard } from "@/components/display";
import { getProjects } from "@/lib/data";

export const metadata = { title: "Projek" };
export default async function Page({ searchParams }: { searchParams: Promise<{ tapis?: string }> }) {
  const { tapis } = await searchParams, all = await getProjects();
  const sold = all.filter((p) => p.status === "Terjual"), open = all.filter((p) => p.status !== "Terjual");
  const list = tapis === "terjual" ? sold : tapis === "belum" ? open : all;
  const add = <Link href="/projek/baru" className="btn btn-main"><Plus className="size-4" />Projek baru</Link>;
  const tab = (key: string | undefined, label: string, n: number) => <Link href={key ? `/projek?tapis=${key}` : "/projek"} aria-current={tapis === key ? "page" : undefined} className="chip">{label} <span className="num ml-1.5 text-dim">{n}</span></Link>;
  return (
    <>
      <Head title="Projek">{add}</Head>
      <nav aria-label="Tapis projek" className="-mx-1 mb-5 flex gap-1 overflow-x-auto px-1">{tab(undefined, "Semua", all.length)}{tab("belum", "Belum terjual", open.length)}{tab("terjual", "Terjual", sold.length)}</nav>
      {list.length ? <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{list.map((p) => <ProjectCard key={p.id} p={p} />)}</div>
        : <Empty title={all.length ? "Tiada projek di sini" : "Belum ada projek"} text={tapis === "terjual" ? "Projek masuk ke sini bila statusnya ditukar kepada Terjual." : "Tambah rumah yang kau baru deal untuk mula merekod."}>{!all.length && add}</Empty>}
    </>
  );
}
