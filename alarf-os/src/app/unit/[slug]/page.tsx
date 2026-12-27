import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MessageCircle } from "lucide-react";
import { Compare } from "@/components/compare";
import { Gallery } from "@/components/gallery";
import { Terrace } from "@/components/masthead";
import { rm, videoEmbed } from "@/lib/calc";
import { UNIT_WORDS, askLink, unitPlace } from "@/lib/listing";
import { SITE, coverOf, getUnit, withLinks } from "@/lib/unit";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const u = await getUnit((await params).slug);
  if (!u) return { title: { absolute: "House not listed" } };
  const t = UNIT_WORDS[u.lang], title = `${u.title}${u.sold ? ` (${t.sold})` : ""}`, description = [u.price && rm(u.price), unitPlace(u), u.beds && `${u.beds} ${t.beds.toLowerCase()}`, u.company].filter(Boolean).join(" · "), url = `${SITE}/unit/${u.slug}`;
  return { title: { absolute: `${title} | ${u.company}` }, description, openGraph: { title, description, url, siteName: u.company, type: "website", images: coverOf(u) ? [`${url}/cover`] : [] }, twitter: { card: "summary_large_image" } };
}

export default async function Page({ params }: Props) {
  const found = await getUnit((await params).slug);
  if (!found) notFound();
  const u = await withLinks(found), t = UNIT_WORDS[u.lang], pics = (k: "before" | "after") => u.media.filter((m) => m.kind === k && m.src).map((m) => m.src!);
  const before = pics("before"), after = pics("after"), videos = u.media.filter((m) => m.kind === "video"), cover = after[0] ?? before[0], ask = askLink(u, `${SITE}/unit/${u.slug}`);
  const facts = [[t.beds, u.beds], [t.baths, u.baths], [t.size, u.sqft && `${u.sqft.toLocaleString("en-MY")} sq ft`]].filter(([, v]) => v !== null && v !== 0);
  const price = u.price ? rm(u.price) : t.noPrice;
  const button = (extra: string) => ask && <a href={ask} target="_blank" rel="noreferrer" className={`btn btn-main ${extra}`}><MessageCircle className="size-4" />{u.sold ? t.askSold : t.ask}</a>;
  return (
    <div lang={u.lang}>
      <div className="dusk" aria-hidden><div className="absolute inset-x-0 bottom-0 h-[38vh] opacity-20"><Terrace lit={false} /></div></div>
      <main className="mx-auto max-w-6xl px-4 pt-4 pb-36 sm:px-8 sm:pt-8 lg:pb-16">
        <header className={`relative flex flex-col justify-end overflow-hidden rounded-[24px] ${cover ? "min-h-[74dvh] sm:min-h-[36rem]" : "panel"}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {cover && <img src={cover} alt={u.title} fetchPriority="high" className="absolute inset-0 size-full object-cover" />}
          <div className={`relative p-6 sm:p-10 ${cover ? "shade" : ""}`}>
            <p className={`mb-3 w-fit rounded-full px-3.5 py-1.5 text-sm font-semibold ${u.sold ? "bg-ink text-bg" : "bg-lamp text-lampink"}`}>{u.sold ? t.sold : t.sale}</p>
            <h1 className="max-w-3xl text-[clamp(2rem,8vw,4rem)] leading-[1.05] font-semibold break-words">{u.title}</h1>
            <p className="mt-3 text-lg text-ink/85">{unitPlace(u)}</p>
          </div>
        </header>

        <section className={`panel mt-4 flex-wrap items-center justify-between gap-x-10 gap-y-6 p-6 sm:p-8 ${u.sold && !facts.length ? "hidden lg:flex" : "flex"}`} aria-label={t.price}>
          {!u.sold && <p className={u.price ? "figure text-[clamp(2.25rem,10vw,3.25rem)]" : "text-2xl font-semibold"}>{price}</p>}
          {facts.length > 0 && <dl className="flex flex-wrap gap-x-10 gap-y-4">{facts.map(([k, v]) => <div key={k}><dt className="text-sm text-dim">{k}</dt><dd className="num mt-1 text-xl font-semibold">{v}</dd></div>)}</dl>}
          {button("hidden! lg:inline-flex! min-h-13! px-7!")}
        </section>

        {u.about && <section className="mt-12 max-w-2xl"><h2 className="text-2xl font-semibold">{t.about}</h2><p className="mt-4 text-[17px] leading-relaxed break-words whitespace-pre-line">{u.about}</p></section>}
        {before[0] && after[0] && <section className="mt-12"><h2 className="text-2xl font-semibold">{t.drag}</h2><p className="mt-1 mb-5 text-dim">{t.dragHint}</p><Compare before={before[0]} after={after[0]} words={{ before: t.before, after: t.after, label: t.compare }} /></section>}
        {videos.length > 0 && <section className="mt-12"><h2 className="mb-5 text-2xl font-semibold">{t.videos}</h2><div className="grid gap-4 sm:grid-cols-2">{videos.map((v, i) => {
          const embed = v.url && videoEmbed(v.url);
          return v.src ? <video key={i} src={v.src} controls preload="metadata" playsInline className="max-h-[80dvh] w-full rounded-[20px] bg-black" /> : embed ? <iframe key={i} src={embed} title={t.videos} allow="fullscreen; picture-in-picture" loading="lazy" className="aspect-video w-full rounded-[20px]" /> : v.url ? <a key={i} href={v.url} target="_blank" rel="noreferrer" className="panel flex aspect-video items-center justify-center font-semibold">{t.watch}</a> : null;
        })}</div></section>}
        {after.length > 1 && <section className="mt-12"><h2 className="mb-5 text-2xl font-semibold">{t.photos}</h2><Gallery list={after} title={u.title} words={t} /></section>}
        {before.length > 1 && <section className="mt-12"><h2 className="mb-5 text-2xl font-semibold">{t.old}</h2><Gallery list={before} title={`${u.title}, ${t.before.toLowerCase()}`} words={t} /></section>}

        <footer className="mt-16 flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-line pt-7">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {u.logo && <img src={u.logo} alt="" className="h-14 rounded-xl bg-white object-contain p-2" />}
          <div className="min-w-0"><p className="font-semibold">{u.company}</p><p className="text-dim">{[u.phone, u.handle].filter(Boolean).join(" · ")}</p></div>
        </footer>
      </main>
      {ask && <div className="glass dock fixed! inset-x-3 bottom-[max(12px,env(safe-area-inset-bottom))] z-20 flex items-center gap-3 rounded-[26px] p-2.5 lg:hidden">{!u.sold && <p className="num min-w-0 flex-1 pl-2.5 text-[15px] leading-tight font-semibold">{price}</p>}{button(u.sold ? "min-h-12! flex-1" : "min-h-12!")}</div>}
    </div>
  );
}
