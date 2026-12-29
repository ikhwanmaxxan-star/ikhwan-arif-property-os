"use client";

import { OWNER } from "@/lib/company";
import { useState } from "react";
import { ChevronDown, Copy, Pause, Play } from "lucide-react";
import { toast } from "sonner";
import type { Settings } from "@/lib/types";

/** "Al-Arf Sdn. Bhd." is set as AL ARF when it is used as the big name. */
export const wordmark = (company: string) => company.replace(/\s*sdn\.?\s*bhd\.?\s*$/i, "").replace(/-/g, " ").toUpperCase();

const UNITS = [0, 230, 460, 690, 920, 1150];

/** A terrace row. Drawn twice: as a plan (before) and as finished homes with the lights on (after). */
export function Terrace({ lit, glass = "#ffd98c" }: { lit: boolean; glass?: string }) {
  const c = lit
    ? { roof: "#4a5450", wall: "#343c39", gable: "#3e4744", slab: "#f4b94a", glass, door: "#1b1f1e", edge: "none", bar: "#7a5a1e" }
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

const Frame = ({ children, className = "" }: { children: React.ReactNode; className?: string }) => <svg viewBox="0 0 1380 300" preserveAspectRatio="xMidYMax slice" className={`absolute inset-0 size-full ${className}`} fill="none" strokeWidth="1.5" aria-hidden>{children}</svg>;

/** The same row years before: patched roof, stained walls, broken windows, weeds. */
function OldTerrace() {
  return (
    <Frame>
      {UNITS.map((x, i) => (
        <g key={x} transform={`translate(${x})`}>
          <path d="M0 88V52l40-3 60 4 70-5 60 4v36z" fill="#4a3d33" /><path d="M0 88h230v202H0z" fill="#4b483e" /><path d="M24 90 115 28l91 62v82H24z" fill="#565247" />
          <path d={i % 2 ? "M150 62h34v18h-34zM30 58h22v14H30z" : "M172 56h40v22h-40z"} fill="#1a1816" /><path d="M24 90 115 28l91 62" stroke="#33291f" strokeWidth="6" />
          <path d="M30 118c14 10 8 30 14 50H26v-50zM186 96c10 20 4 40 16 74h-22c4-30-2-50 6-74zM0 230c20-8 30 20 42 60H0z" fill="#3a382f" />
          <path d="M62 104h106v50H62z" fill="#171a18" /><path d="M97 104v50M133 104v50" stroke="#6b6252" strokeWidth="3" /><path d={i % 2 ? "M58 112 172 140M58 142 170 108" : "m64 106 22 20-8 26M160 106l-16 22 20 22"} stroke={i % 2 ? "#7a6146" : "#8b948f"} strokeWidth={i % 2 ? 9 : 2} />
          <path d="m8 174 214 5v9L8 183z" fill="#5d5546" /><path d="M14 183h9v107h-9zM207 187h9v103h-9z" fill="#3f3c33" />
          <path d="M42 204h98v86H42z" fill="#2a2824" /><path d="M42 222h98M42 240h98M42 258h98M42 275h98" stroke="#4d463a" strokeWidth="3" /><path d="m156 208 36-4v86h-36z" fill="#3b2c20" />
          <path d="m192 96-10 18 8 14-12 20M38 190l10 16-8 14 9 18" stroke="#24221d" strokeWidth="2.5" />
          <path d="M4 290c4-16 2-24-3-32M10 290c0-14 6-22 12-26M146 290c-2-16-8-22-14-26M151 290c1-18 6-26 4-36M200 290c4-14 12-18 18-20M206 290c0-20-5-28-8-34" stroke="#5f6f45" strokeWidth="3.5" strokeLinecap="round" />
        </g>
      ))}
      <path d="M0 290h1380" stroke="#5b5445" strokeWidth="3" />
    </Frame>
  );
}

/** Poles, planks and ladders that stand in front of the plan while the work goes on. */
const Scaffold = () => (
  <Frame>{UNITS.map((x, i) => <g key={x} transform={`translate(${x})`} stroke="#b98d3f"><path d="M34 290V70M115 290V20M196 290V70" strokeWidth="3" /><path d="M20 196h190M20 98h190" strokeWidth="6" /><path d="m34 196 81-98M196 196l-81-98" strokeOpacity="0.5" />{i % 2 === 0 && <path d="M60 290 82 196M74 290l22-94M64 274h14M69 252h14M74 230h14M79 208h14" />}</g>)}</Frame>
);

/** Lamps behind the glass, in three groups so the street lights up house by house. */
const Lamps = ({ group }: { group: number }) => <Frame className={`lamps lamps-${group}`}>{UNITS.map((x, i) => i % 3 === group && <g key={x} transform={`translate(${x})`}><path d="M62 104h106v50H62zM42 204h98v86H42z" fill="#ffd98c" /><path d="M97 104v50M133 104v50M91 204v86" stroke="#7a5a1e" /></g>)}</Frame>;

/** Shows only the part of a picture on one side of a moving line. The two boxes slide against each other, which phones draw without repainting. */
const Side = ({ of, children }: { of: string; children: React.ReactNode }) => <div className={`side ${of}`}><div>{children}</div></div>;

/** A run-down street is planned, scaffolded, finished and lit, over and over. */
function Renovation() {
  const [paused, setPaused] = useState(false);
  return (
    <div className={`renovation relative ${paused ? "is-paused" : ""}`}>
      <div className="flex h-11 items-center justify-between pr-3 pl-6 sm:pl-9">
        <p className="relative h-6 flex-1 text-sm font-semibold" aria-hidden><span className="step step-1">Before</span><span className="step step-2 text-lamp">Renovating</span><span className="step step-3">After</span></p>
        <button type="button" onClick={() => setPaused(!paused)} aria-label={paused ? "Play the renovation animation" : "Pause the renovation animation"} className="btn btn-icon bg-transparent text-dim motion-reduce:hidden">{paused ? <Play className="size-4" /> : <Pause className="size-4" />}</button>
      </div>
      <div className="relative h-36 overflow-hidden sm:h-52" aria-hidden>
        <div className="old absolute inset-0"><Side of="leave-1"><OldTerrace /></Side></div>
        <Side of="arrive-1"><Side of="leave-2"><Terrace lit={false} /><Scaffold /></Side></Side>
        <div className="new absolute inset-0"><Side of="arrive-2"><Terrace lit glass="#55605c" /><Lamps group={0} /><Lamps group={1} /><Lamps group={2} /></Side></div>
        <div className="edge edge-1"><span /></div><div className="edge edge-2"><span /></div>
      </div>
    </div>
  );
}

/** Company headline over the street that Al-Arf renovates. */
export function Masthead({ s }: { s: Settings }) {
  const [open, setOpen] = useState(false);
  const facts = [["Company", s.company], ["SSM no.", s.ssm], ["Phone", s.phone], ["Social media", s.handle]].filter(([, v]) => v);
  const copy = async () => { try { await navigator.clipboard.writeText(s.bank_account!); toast.success("Account number copied"); } catch { toast.error("Could not copy. Press and hold the number to copy it."); } };
  return (
    <section aria-label="About the company" className="panel mb-10 overflow-hidden">
      <div className="px-6 pt-7 pb-2 sm:px-9 sm:pt-9">
        <p className="wordmark text-[clamp(3.25rem,15vw,7.5rem)]">{wordmark(s.company)}</p>
        <p className="mt-4 text-lg sm:text-xl">Fully owned by <span className="font-semibold text-lamp">{OWNER}</span></p>
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="maklumat-syarikat" className="btn mt-5 lg:hidden">Company details<ChevronDown className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} /></button>
        <dl id="maklumat-syarikat" className={`${open ? "grid" : "hidden"} mt-6 grid-cols-2 gap-x-8 gap-y-4 text-sm lg:flex lg:flex-wrap lg:gap-x-12`}>
          {facts.map(([k, v]) => <div key={k} className="min-w-0"><dt className="text-dim">{k}</dt><dd className="mt-0.5 font-medium break-words">{v}</dd></div>)}
          {s.bank_account && <div className="col-span-2"><dt className="text-dim">{s.bank_name ?? "Bank account"}</dt><dd className="num mt-0.5 flex items-center gap-1 font-medium">{s.bank_account}<button type="button" onClick={copy} aria-label="Copy account number" className="btn btn-icon -my-2.5"><Copy className="size-4" /></button></dd></div>}
          {s.address && <div className="col-span-2 lg:max-w-sm"><dt className="text-dim">Address</dt><dd className="mt-0.5 font-medium break-words whitespace-pre-line">{s.address}</dd></div>}
        </dl>
      </div>
      <Renovation />
    </section>
  );
}
