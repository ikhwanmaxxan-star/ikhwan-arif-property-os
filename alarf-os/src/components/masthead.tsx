"use client";

import { OWNER } from "@/lib/company";
import { useState, type PointerEvent } from "react";
import { ChevronDown, Copy } from "lucide-react";
import { toast } from "sonner";
import type { Settings } from "@/lib/types";

/** "Al-Arf Sdn. Bhd." is set as AL ARF when it is used as the big name. */
export const wordmark = (company: string) => company.replace(/\s*sdn\.?\s*bhd\.?\s*$/i, "").replace(/-/g, " ").toUpperCase();

const UNITS = [0, 230, 460, 690, 920, 1150];

/** A terrace row. Drawn twice: as a plan (before) and as finished homes with the lights on (after). */
export function Terrace({ lit }: { lit: boolean }) {
  const c = lit
    ? { roof: "#4a5450", wall: "#343c39", gable: "#3e4744", slab: "#f4b94a", glass: "#ffd98c", door: "#1b1f1e", edge: "none", bar: "#7a5a1e" }
    : { roof: "none", wall: "none", gable: "none", slab: "none", glass: "none", door: "none", edge: "#56625e", bar: "#56625e" };
  return (
    <svg viewBox="0 0 1380 300" preserveAspectRatio="xMidYMax slice" className="absolute inset-0 size-full" fill="none" stroke={c.edge} strokeWidth="1.5" aria-hidden>
      {UNITS.map((x, i) => (
        <g key={x} transform={`translate(${x})`}>
          <path d="M0 88V48h230v40z" fill={c.roof} /><path d="M0 88h230v202H0z" fill={c.wall} />
          <path d="M24 90 115 26l91 64v82H24z" fill={c.gable} />
          <path d="M62 104h106v50H62z" fill={lit && i % 3 === 1 ? "#55605c" : c.glass} /><path d="M97 104v50M133 104v50" stroke={c.bar} />
          <path d="M8 172h214v11H8z" fill={c.slab} /><path d="M14 183h9v107h-9zM207 183h9v107h-9z" fill={c.gable} />
          <path d="M42 204h98v86H42z" fill={c.glass} /><path d="M91 204v86" stroke={c.bar} /><path d="M156 204h36v86h-36z" fill={c.door} />
          {!lit && <path d="M0 48 230 88M0 88 230 48M42 204l98 86M140 204l-98 86" strokeOpacity="0.45" strokeDasharray="4 6" />}
        </g>
      ))}
      <path d="M0 290h1380" stroke={lit ? "#f4b94a" : c.edge} strokeWidth="3" />
    </svg>
  );
}

/** Company headline. The light line is the renovation: plans on its left, finished homes on its right. It follows the pointer. */
export function Masthead({ s }: { s: Settings }) {
  const [open, setOpen] = useState(false);
  const move = (e: PointerEvent<HTMLElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--scan", `${Math.min(97, Math.max(3, ((e.clientX - r.left) * 100) / r.width))}%`);
  };
  const facts = [["Company", s.company], ["SSM no.", s.ssm], ["Phone", s.phone], ["Social media", s.handle]].filter(([, v]) => v);
  const copy = async () => { try { await navigator.clipboard.writeText(s.bank_account!); toast.success("Account number copied"); } catch { toast.error("Could not copy. Press and hold the number to copy it."); } };
  return (
    <section lang="en" aria-label="About the company" onPointerMove={move} className="masthead panel mb-10 overflow-hidden">
      <div className="px-6 pt-7 pb-6 sm:px-9 sm:pt-9">
        <p className="wordmark text-[clamp(3.25rem,15vw,7.5rem)]">{wordmark(s.company)}</p>
        <p className="mt-4 text-lg sm:text-xl">Fully owned by <span className="font-semibold text-lamp">{OWNER}</span></p>
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="maklumat-syarikat" className="btn mt-5 lg:hidden">Company details<ChevronDown className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} /></button>
        <dl id="maklumat-syarikat" className={`${open ? "grid" : "hidden"} mt-6 grid-cols-2 gap-x-8 gap-y-4 text-sm lg:flex lg:flex-wrap lg:gap-x-12`}>
          {facts.map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-dim">{k}</dt><dd className="mt-0.5 font-medium break-words">{v}</dd></div>)}
          {s.bank_account && <div className="col-span-2"><dt className="text-dim">{s.bank_name ?? "Bank account"}</dt><dd className="num mt-0.5 flex items-center gap-1 font-medium">{s.bank_account}<button type="button" onClick={copy} aria-label="Copy account number" className="btn btn-icon -my-2.5"><Copy className="size-4" /></button></dd></div>}
          {s.address && <div className="col-span-2 lg:max-w-sm"><dt className="text-dim">Address</dt><dd className="mt-0.5 font-medium break-words whitespace-pre-line">{s.address}</dd></div>}
        </dl>
      </div>
      <div className="relative h-36 sm:h-52" aria-hidden>
        <Terrace lit={false} />
        <div className="scan-lit absolute inset-0"><Terrace lit /></div>
        <span className="scan-line" />
      </div>
    </section>
  );
}
