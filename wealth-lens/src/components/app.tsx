"use client";
import { ChartNoAxesCombined, ChevronsLeft, ChevronsRight, Database, FlaskConical, GitCompareArrows, Goal, LayoutDashboard, Library, Menu, Moon, Presentation, Settings2, ShieldCheck, SlidersHorizontal, Sun } from "lucide-react";
import { MotionConfig } from "framer-motion";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { toast, Toaster } from "sonner";
import { date } from "@/lib/format";
import { StoreProvider, useL, useLang, useStore, useWindow } from "@/lib/store";
import { Mark } from "./mark";
import { Overview } from "./overview";
import { go, useRoute, VIEWS, type View } from "./route";
import { Avatar } from "./settings";
import { RiskLine } from "./shared";
import { cn, Modal } from "./ui";

const load = { compare: () => import("./compare"), history: () => import("./history"), simulator: () => import("./simulator"), goals: () => import("./goals"), explorer: () => import("./explorer"), data: () => import("./data"), settings: () => import("./settings"), present: () => import("./present"), report: () => import("./report"), pdf: () => import("@/lib/pdf"), jspdf: () => import("jspdf"), xr: () => import("read-excel-file/browser"), xw: () => import("write-excel-file/universal-single-thread") };
const Compare = lazy(() => load.compare().then((m) => ({ default: m.Compare }))), History = lazy(() => load.history().then((m) => ({ default: m.History }))), Simulator = lazy(() => load.simulator().then((m) => ({ default: m.Simulator }))), Goals = lazy(() => load.goals().then((m) => ({ default: m.Goals }))), Explorer = lazy(() => load.explorer().then((m) => ({ default: m.Explorer }))), DataView = lazy(() => load.data().then((m) => ({ default: m.DataView }))), SettingsView = lazy(() => load.settings().then((m) => ({ default: m.SettingsView }))), Present = lazy(() => load.present().then((m) => ({ default: m.Present }))), Report = lazy(() => load.report().then((m) => ({ default: m.Report })));

const ICONS: Record<View, typeof Goal> = { overview: LayoutDashboard, compare: GitCompareArrows, history: ChartNoAxesCombined, simulator: SlidersHorizontal, goals: Goal, funds: Library, data: Database, settings: Settings2 };
const useNames = (): Record<View, string> => { const L = useL(); return { overview: L("Gambaran ringkas", "Overview"), compare: L("Perbandingan dana", "Fund comparison"), history: L("Prestasi sejarah", "Historical performance"), simulator: L("Simulator pelaburan", "Investment simulator"), goals: L("Perancang persaraan", "Retirement planner"), funds: L("Penerokaan dana", "Fund explorer"), data: L("Pengurusan data", "Data management"), settings: L("Tetapan", "Settings") }; };

export default function App() {
  const warned = useRef(false);
  const failed = useCallback((e: unknown) => { console.error(e); if (!warned.current) { warned.current = true; toast.error("Storan peranti tidak tersedia. Perubahan tidak akan disimpan. / Device storage is unavailable, so changes will not be saved."); } }, []);
  return <MotionConfig reducedMotion="user"><StoreProvider onStorageError={failed}><Shell /></StoreProvider></MotionConfig>;
}

function Shell() {
  const { view, id } = useRoute(), { settings: s, setSettings, demo } = useStore(), L = useL(), names = useNames(), [slim, setSlim] = useState(() => innerWidth < 1440), [menu, setMenu] = useState(false), [present, setPresent] = useState(false), [report, setReport] = useState(false);
  useEffect(() => { scrollTo({ top: 0 }); document.title = `${names[view]} · Wealth Lens`; }, [view, id, names]);
  useEffect(() => {
    // Fetch every screen while idle, so all of them work offline after one visit.
    const t = setTimeout(async () => { for (const f of Object.values(load)) await f().catch(() => {}); if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) { const r = await navigator.serviceWorker.ready; r.active?.postMessage({ cache: performance.getEntriesByType("resource").map((x) => x.name).filter((x) => x.includes("/_next/static/")) }); } }, 2500);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {});
    return () => clearTimeout(t);
  }, []);
  const lang = () => setSettings((x) => ({ ...x, lang: x.lang === "ms" ? "en" : "ms" })), theme = () => setSettings((x) => ({ ...x, theme: x.theme === "dark" ? "light" : "dark" })), start = () => { setMenu(false); setPresent(true); }, dark = s.theme === "dark";
  const item = (v: View, i: number, wide: boolean) => { const I = ICONS[v], on = v === view; return <button key={v} type="button" title={wide ? undefined : names[v]} aria-label={names[v]} aria-current={on ? "page" : undefined} onClick={() => { go(v); setMenu(false); }} className={cn("relative flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-medium text-dim transition-colors hover:bg-raised hover:text-ink", on && "bg-raised font-semibold text-ink before:absolute before:inset-y-2.5 before:left-0 before:w-[3px] before:rounded-full before:bg-gold", !wide && "justify-center px-0")}><I className={cn("size-[1.15rem] shrink-0", on && "text-gold")} />{wide && <><span className="flex-1 text-left">{names[v]}</span><span className="num text-xs text-dim/80">{String(i + 1).padStart(2, "0")}</span></>}</button>; };
  const loading = <div className="grid min-h-96 place-items-center" role="status" aria-label={L("Memuatkan", "Loading")}><Mark className="size-10 animate-pulse" /></div>;

  return <>
    <div inert={present} className="flex min-h-dvh">
      <aside className={cn("sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-panel px-3 pt-[max(1.25rem,env(safe-area-inset-top))] pb-4 transition-[width] duration-300 md:flex", slim ? "w-[4.75rem]" : "w-64")}>
        <button type="button" onClick={() => go("overview")} className={cn("mb-7 flex items-center gap-3 px-1.5", slim && "justify-center px-0")} aria-label="Wealth Lens"><Mark className="size-9 shrink-0" />{!slim && <span className="text-left"><span className="block text-lg leading-tight font-semibold tracking-tight">Wealth Lens</span><span className="block text-[0.7rem] leading-snug text-dim">Investment Performance &<br />Wealth Intelligence</span></span>}</button>
        <nav aria-label={L("Menu utama", "Main menu")} className="space-y-1">{VIEWS.map((v, i) => item(v, i, !slim))}</nav>
        <button type="button" onClick={() => setSlim(!slim)} aria-expanded={!slim} aria-label={slim ? L("Buka bar sisi", "Expand sidebar") : L("Kecilkan bar sisi", "Collapse sidebar")} className={cn("mt-auto flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm text-dim hover:bg-raised hover:text-ink", slim && "justify-center px-0")}>{slim ? <ChevronsRight className="size-5" /> : <><ChevronsLeft className="size-5" />{L("Kecilkan", "Collapse")}</>}</button>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-bg/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
          <div className="flex min-h-16 items-center gap-2 px-4 md:px-7"><button type="button" className="md:hidden" onClick={() => go("overview")} aria-label="Wealth Lens"><Mark className="size-8" /></button><h1 className="min-w-0 flex-1 truncate text-lg md:text-xl">{names[view]}</h1><Updated />
            <button type="button" className="btn btn-ghost !px-3 max-md:hidden" onClick={lang} aria-label={L("Tukar ke bahasa Inggeris", "Switch to Bahasa Malaysia")}>{s.lang === "ms" ? "BM" : "EN"}</button>
            <button type="button" className="btn btn-ghost btn-icon max-md:hidden" onClick={theme} aria-label={dark ? L("Mod cerah", "Light mode") : L("Mod gelap", "Dark mode")}>{dark ? <Sun className="size-[1.15rem]" /> : <Moon className="size-[1.15rem]" />}</button>
            <button type="button" className="btn btn-icon lg:w-auto lg:px-4" onClick={start} aria-label={L("Mod persembahan", "Presentation mode")}><Presentation className="size-[1.15rem]" /><span className="max-lg:hidden">{L("Persembahan", "Present")}</span></button>
            <button type="button" className="ml-1 flex min-h-11 items-center gap-2.5 rounded-xl text-left max-md:hidden" onClick={() => go("settings")} aria-label={L(`Profil perunding: ${s.consultant.name}`, `Consultant profile: ${s.consultant.name}`)}><Avatar /><span className="hidden max-w-44 xl:block"><span className="block truncate text-sm leading-tight font-semibold">{s.consultant.name}</span><span className="block truncate text-xs text-dim">{s.consultant.designation}</span></span></button></div>
          {demo && <button type="button" onClick={() => go("data")} className="flex w-full items-center justify-center gap-2 bg-gold/12 px-4 py-1.5 text-center text-xs font-semibold text-gold"><FlaskConical className="size-3.5 shrink-0" />{L("Mod Demo: semua dana dan angka adalah rekaan", "Demo Mode: all funds and figures are fictional")}</button>}
        </header>
        <main className="mx-auto w-full max-w-[104rem] flex-1 px-4 py-5 md:px-7 md:py-6"><div key={view} className="rise"><Suspense fallback={loading}>
          {view === "overview" && <Overview onPresent={start} onReport={() => setReport(true)} />}{view === "compare" && <Compare />}{view === "history" && <History />}{view === "simulator" && <Simulator onReport={() => setReport(true)} />}{view === "goals" && <Goals />}{view === "funds" && <Explorer id={id} />}{view === "data" && <DataView id={id} />}{view === "settings" && <SettingsView />}
        </Suspense></div></main>
        <footer className="border-t border-line px-4 py-5 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:px-7 md:pb-5"><RiskLine className="max-w-[110ch]" /><p className="mt-2 text-xs text-dim">{L("Alat bantu persembahan perunding. Bukan aplikasi rasmi Public Mutual atau mana-mana syarikat unit amanah.", "A consultant's presentation aid. Not an official application of Public Mutual or any unit trust company.")}</p></footer>
      </div>
      <nav aria-label={L("Menu pantas", "Quick menu")} className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)] md:hidden">{([["overview", L("Utama", "Home")], ["compare", L("Banding", "Compare")], ["simulator", L("Simulasi", "Simulate")], ["goals", L("Matlamat", "Goals")]] as [View, string][]).map(([v, n]) => { const I = ICONS[v]; return <button key={v} type="button" aria-current={v === view ? "page" : undefined} onClick={() => go(v)} className={cn("flex min-h-16 flex-col items-center justify-center gap-1 text-[0.7rem] font-semibold text-dim", v === view && "text-gold")}><I className="size-5" />{n}</button>; })}<button type="button" onClick={() => setMenu(true)} aria-haspopup="dialog" className="flex min-h-16 flex-col items-center justify-center gap-1 text-[0.7rem] font-semibold text-dim"><Menu className="size-5" />Menu</button></nav>
    </div>
    <Modal open={menu} onClose={() => setMenu(false)} title="Wealth Lens"><nav aria-label={L("Semua halaman", "All pages")} className="space-y-1">{VIEWS.map((v, i) => item(v, i, true))}</nav><div className="mt-5 grid grid-cols-2 gap-2 border-t border-line pt-5"><button type="button" className="btn" onClick={lang}>{s.lang === "ms" ? "English" : "Bahasa Malaysia"}</button><button type="button" className="btn" onClick={theme}>{dark ? <Sun className="size-4" /> : <Moon className="size-4" />}{dark ? L("Cerah", "Light") : L("Gelap", "Dark")}</button><button type="button" className="btn btn-main col-span-2" onClick={start}><Presentation className="size-4" />{L("Mula persembahan", "Start presentation")}</button></div></Modal>
    <Suspense fallback={null}>{present && <Present onExit={() => setPresent(false)} onReport={() => setReport(true)} />}{report && <Report onClose={() => setReport(false)} />}</Suspense>
    <Toaster theme={s.theme} position="top-center" toastOptions={{ style: { background: "var(--panel)", border: "1px solid var(--line)", color: "var(--ink)", borderRadius: 14, fontFamily: "inherit" } }} />
  </>;
}
function Updated() {
  const w = useWindow(), { demo } = useStore(), L = useL(), lang = useLang();
  return <p className="mr-1 text-right text-xs text-dim max-sm:hidden"><span className="block">{L("Data setakat", "Data as at")}</span><span className="flex items-center gap-1 font-semibold text-ink">{!demo && w && <ShieldCheck className="size-3.5 text-pos" />}{w ? date(w.last, lang) : "N/A"}</span></p>;
}
