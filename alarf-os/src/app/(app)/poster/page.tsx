import Link from "next/link";
import { Empty, Head } from "@/components/display";
import { PosterStudio } from "@/components/poster-studio";
import { VideoStudio } from "@/components/video-studio";
import { getProject, getProjects, getSettings } from "@/lib/data";

export const metadata = { title: "Posters and videos" };
export default async function Page({ searchParams }: { searchParams: Promise<{ projek?: string; jenis?: string }> }) {
  const [all, settings, { projek, jenis }] = await Promise.all([getProjects(), getSettings(), searchParams]);
  const id = projek ?? all.find((p) => p.status === "Terjual" && p.cover)?.id ?? all.find((p) => p.cover)?.id ?? all[0]?.id;
  const d = id ? await getProject(id) : null;
  if (!d) return <><Head title="Posters and videos" /><Empty title="No project to make a poster or video for yet" text="Add a project with before and after photos first."><Link href="/projek/baru" className="btn btn-main">New project</Link></Empty></>;
  const video = jenis === "video", Studio = video ? VideoStudio : PosterStudio, at = `/poster?projek=${d.project.id}`;
  return (
    <>
      <Head title="Posters and videos"><nav aria-label="What to make" className="flex gap-1"><Link href={at} aria-current={video ? undefined : "page"} className="chip">Poster</Link><Link href={`${at}&jenis=video`} aria-current={video ? "page" : undefined} className="chip">Video</Link></nav></Head>
      <Studio key={d.project.id} project={d.project} projects={all.map(({ id, no, name, status }) => ({ id, no, name, status }))} media={d.media.filter((m) => m.kind !== "video" && m.src)} settings={settings} />
    </>
  );
}
