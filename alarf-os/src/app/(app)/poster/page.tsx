import Link from "next/link";
import { Empty, Head } from "@/components/display";
import { PosterStudio } from "@/components/poster-studio";
import { getProject, getProjects, getSettings } from "@/lib/data";

export const metadata = { title: "Poster" };
export default async function Page({ searchParams }: { searchParams: Promise<{ projek?: string }> }) {
  const [all, settings, { projek }] = await Promise.all([getProjects(), getSettings(), searchParams]);
  const id = projek ?? all.find((p) => p.status === "Terjual" && p.cover)?.id ?? all.find((p) => p.cover)?.id ?? all[0]?.id;
  const d = id ? await getProject(id) : null;
  if (!d) return <><Head title="Poster" /><Empty title="Belum ada projek untuk dibuat poster" text="Tambah projek dan gambar sebelum serta selepas dulu."><Link href="/projek/baru" className="btn btn-main">Projek baru</Link></Empty></>;
  return <><Head title="Poster" /><PosterStudio key={d.project.id} project={d.project} projects={all.map(({ id, no, name, status }) => ({ id, no, name, status }))} media={d.media.filter((m) => m.kind !== "video" && m.src)} settings={settings} /></>;
}
