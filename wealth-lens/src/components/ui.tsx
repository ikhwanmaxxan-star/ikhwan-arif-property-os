"use client";
import { animate, useReducedMotion } from "framer-motion";
import { ArrowDownRight, ArrowUpRight, Check, ChevronDown, Info, Minus, Plus, TriangleAlert, X } from "lucide-react";
import { Dialog as D, Popover as P, Select as S, Slider as Sl, Switch as Sw } from "radix-ui";
import { useEffect, useId, useRef, useState } from "react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { pct } from "@/lib/format";
import { useL } from "@/lib/store";

export const cn = (...a: ClassValue[]) => twMerge(clsx(a));

export function Panel({ title, note, action, children, className }: { title?: React.ReactNode; note?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return <section className={cn("panel min-w-0 p-5 md:p-6", className)}>
    {(title || action) && <div className="mb-5 flex flex-wrap items-start justify-between gap-x-4 gap-y-3"><div className="min-w-0">{title && <h2 className="text-lg">{title}</h2>}{note && <p className="mt-0.5 max-w-[65ch] text-sm text-dim">{note}</p>}</div>{action}</div>}
    {children}
  </section>;
}

/** Counts from the old figure to the new one. */
export function Counter({ value, format, className }: { value: number; format: (v: number) => string; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null), from = useRef(0), still = useReducedMotion(), fmt = useRef(format);
  useEffect(() => { fmt.current = format; });
  useEffect(() => {
    if (still) { from.current = value; if (ref.current) ref.current.textContent = fmt.current(value); return; }
    const c = animate(from.current, value, { duration: 0.7, ease: [0.2, 0.7, 0.2, 1], onUpdate: (v) => { from.current = v; if (ref.current) ref.current.textContent = fmt.current(v); }, onComplete: () => { from.current = value; if (ref.current) ref.current.textContent = fmt.current(value); } });
    return () => c.stop();
  }, [value, still, format]);
  return <span ref={ref} className={cn("num", className)} />;
}

/** Colour, arrow and sign together: gains and losses never rely on colour alone. */
export function Delta({ v, dp = 2, text, className }: { v: number | null | undefined; dp?: number; text?: string; className?: string }) {
  if (v === null || v === undefined || !Number.isFinite(v)) return <span className={cn("text-dim", className)}>N/A</span>;
  const r = Math.round(v * 100 * 10 ** dp), I = r > 0 ? ArrowUpRight : r < 0 ? ArrowDownRight : Minus;
  return <span className={cn("num inline-flex items-center gap-1 whitespace-nowrap font-semibold", r > 0 ? "text-pos" : r < 0 ? "text-neg" : "text-dim", className)}><I className="size-[1.05em] shrink-0" aria-hidden />{text ?? pct(v, dp)}</span>;
}

export function Segmented<T extends string | number>({ value, onChange, options, label, className }: { value: T | null; onChange: (v: T) => void; options: { v: T; label: React.ReactNode; title?: string }[]; label: string; className?: string }) {
  return <div role="group" aria-label={label} className={cn("no-bar flex max-w-full gap-0.5 overflow-x-auto rounded-xl bg-raised p-1", className)}>
    {options.map((o) => <button key={o.v} type="button" title={o.title} aria-pressed={o.v === value} onClick={() => onChange(o.v)} className={cn("min-h-9 shrink-0 grow rounded-[0.6rem] px-2.5 text-sm font-semibold whitespace-nowrap text-dim transition-colors hover:text-ink pointer-coarse:min-h-10", o.v === value && "bg-panel text-ink shadow-sm ring-1 ring-line")}>{o.label}</button>)}
  </div>;
}

export function Toggle({ checked, onChange, label, note }: { checked: boolean; onChange: (v: boolean) => void; label: string; note?: string }) {
  const id = useId();
  return <div className="flex min-h-11 items-center justify-between gap-4"><label htmlFor={id} className="text-sm font-medium">{label}{note && <span className="block text-xs font-normal text-dim">{note}</span>}</label>
    <Sw.Root id={id} checked={checked} onCheckedChange={onChange} className="relative h-7 w-12 shrink-0 rounded-full border border-field bg-raised transition-colors before:absolute before:-inset-2 data-[state=checked]:border-transparent data-[state=checked]:bg-accent"><Sw.Thumb className="block size-5 translate-x-[3px] rounded-full bg-ink transition-transform data-[state=checked]:translate-x-[23px] data-[state=checked]:bg-accent-ink" /></Sw.Root></div>;
}

export function Select<T extends string>({ value, onChange, options, label, className, hideLabel }: { value: T; onChange: (v: T) => void; options: { v: T; label: string }[]; label: string; className?: string; hideLabel?: boolean }) {
  const id = useId();
  return <div className={cn("min-w-0", className)}>{!hideLabel && <label htmlFor={id} className="mb-1.5 block text-sm font-medium">{label}</label>}
    <S.Root value={value} onValueChange={(v) => onChange(v as T)}>
      <S.Trigger id={id} aria-label={hideLabel ? label : undefined} className="input flex items-center justify-between gap-2 text-left text-sm font-medium"><span className="truncate"><S.Value /></span><ChevronDown className="size-4 shrink-0 text-dim" /></S.Trigger>
      <S.Portal><S.Content position="popper" sideOffset={6} className="z-[80] max-h-[min(22rem,var(--radix-select-content-available-height))] min-w-(--radix-select-trigger-width) overflow-hidden rounded-xl border border-line bg-panel p-1 shadow-2xl"><S.Viewport>
        {options.map((o) => <S.Item key={o.v} value={o.v} className="flex min-h-10 cursor-pointer items-center justify-between gap-6 rounded-lg px-3 text-sm outline-none data-[highlighted]:bg-raised"><S.ItemText>{o.label}</S.ItemText><S.ItemIndicator><Check className="size-4 text-accent" /></S.ItemIndicator></S.Item>)}
      </S.Viewport></S.Content></S.Portal>
    </S.Root></div>;
}

/** Accepts typing freely, then tidies and limits the value when you leave the field. */
export function NumberInput({ value, onChange, min = 0, max, dp = 0, prefix, suffix, id, label, className, allowEmpty }: { value: number | null; onChange: (v: number) => void; min?: number; max: number; dp?: number; prefix?: string; suffix?: string; id?: string; label?: string; className?: string; allowEmpty?: () => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const show = value === null ? "" : value.toLocaleString("en-MY", { maximumFractionDigits: dp });
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n * 10 ** dp) / 10 ** dp));
  const commit = () => { if (draft === null) return; const s = draft.replace(/[,\s]/g, ""); if (s === "" && allowEmpty) allowEmpty(); else if (s !== "" && Number.isFinite(Number(s))) onChange(clamp(Number(s))); setDraft(null); };
  return <span className={cn("input flex items-center gap-1.5 focus-within:outline-2 focus-within:outline-gold", className)}>
    {prefix && <span className="text-sm text-dim">{prefix}</span>}
    <input id={id} aria-label={label} inputMode={min < 0 ? "text" : dp ? "decimal" : "numeric"} autoComplete="off" value={draft ?? show} onFocus={(e) => { const t = e.currentTarget; requestAnimationFrame(() => t.select()); }}
      onChange={(e) => { const v = e.target.value; setDraft(v); const n = Number(v.replace(/[,\s]/g, "")); if (v.trim() && Number.isFinite(n) && n >= min && n <= max) onChange(clamp(n)); }} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") e.currentTarget.blur(); }}
      className="num min-w-0 flex-1 bg-transparent font-semibold outline-none" />
    {suffix && <span className="text-sm text-dim">{suffix}</span>}
  </span>;
}

const STEPS = 400;
/** Sliders over money use a curve: RM500 and RM500,000 are both easy to reach. */
const at = (pos: number, max: number) => max * Math.pow(pos / STEPS, 3);
/** Rounds a curved slider position to a friendly amount, never coarser than the slider itself, so every step moves the value. */
const nice = (pos: number, max: number) => { if (pos <= 0) return 0; const v = at(pos, max), gap = v - at(pos - 1, max), s = [10000, 5000, 1000, 500, 100, 50, 10].find((x) => x <= gap) ?? 10; return Math.min(max, Math.round(v / s) * s); };
export function Range({ label, value, onChange, min = 0, max, step = 1, curve, dp = 0, prefix, suffix, note }: { label: string; value: number; onChange: (v: number) => void; min?: number; max: number; step?: number; curve?: boolean; dp?: number; prefix?: string; suffix?: string; note?: string }) {
  const id = useId();
  const pos = curve ? Math.round(Math.pow(value / max, 1 / 3) * STEPS) : value;
  // Near zero several positions round to the same amount; a key press then moves on by RM10 or more.
  const step1 = (v: number) => { const n = nice(v, max); return n !== value || v === pos ? n : Math.min(max, Math.max(0, value + (v > pos ? 10 : -10))); };
  return <div><div className="mb-1 flex items-center justify-between gap-3"><label htmlFor={id} className="text-sm font-medium">{label}{note && <span className="block text-xs font-normal text-dim">{note}</span>}</label><NumberInput id={id} value={value} onChange={onChange} min={min} max={max} dp={dp} prefix={prefix} suffix={suffix} className="w-[8.75rem] shrink-0 [&_input]:text-right" /></div>
    <Sl.Root value={[pos]} min={curve ? 0 : min} max={curve ? STEPS : max} step={curve ? 1 : step} onValueChange={([v]) => onChange(curve ? step1(v) : Number(v.toFixed(dp)))} className="relative flex h-9 touch-none items-center select-none">
      <Sl.Track className="relative h-1.5 grow rounded-full bg-raised"><Sl.Range className="absolute h-full rounded-full bg-accent" /></Sl.Track>
      <Sl.Thumb aria-label={label} className="block size-6 rounded-full border-[5px] border-accent bg-panel shadow-md transition-transform hover:scale-110 pointer-coarse:size-7" />
    </Sl.Root></div>;
}

export function Field({ label, note, children }: { label: string; note?: string; children: React.ReactNode }) {
  return <label className="block"><span className="mb-1.5 block text-sm font-medium">{label}</span>{children}{note && <span className="mt-1 block text-xs text-dim">{note}</span>}</label>;
}

export function Modal({ open, onClose, title, note, children, wide }: { open: boolean; onClose: () => void; title: string; note?: string; children: React.ReactNode; wide?: boolean }) {
  const L = useL();
  return <D.Root open={open} onOpenChange={(o) => !o && onClose()}><D.Portal>
    <D.Overlay className="fixed inset-0 z-[60] animate-[fade_.2s] bg-black/60 backdrop-blur-[2px]" />
    <D.Content aria-describedby={undefined} className={cn("panel fixed inset-x-0 bottom-0 z-[61] max-h-[92dvh] animate-[rise_.3s] overflow-y-auto rounded-b-none p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] outline-none sm:inset-0 sm:m-auto sm:h-fit sm:w-[calc(100%-3rem)] sm:rounded-b-[1.125rem] sm:p-7", wide ? "sm:max-w-3xl" : "sm:max-w-lg")}>
      <div className="mb-5 flex items-start justify-between gap-4"><div><D.Title className="text-xl">{title}</D.Title>{note && <p className="mt-1 text-sm text-dim">{note}</p>}</div><D.Close className="btn btn-ghost btn-icon -mt-2 -mr-2 shrink-0" aria-label={L("Tutup", "Close")}><X className="size-5" /></D.Close></div>
      {children}
    </D.Content></D.Portal></D.Root>;
}
export const Popover = ({ trigger, children, align = "start", open, onOpenChange, className }: { trigger: React.ReactNode; children: React.ReactNode; align?: "start" | "end"; open?: boolean; onOpenChange?: (o: boolean) => void; className?: string }) => (
  <P.Root open={open} onOpenChange={onOpenChange}><P.Trigger asChild>{trigger}</P.Trigger><P.Portal><P.Content align={align} sideOffset={8} collisionPadding={12} className={cn("z-[80] rounded-2xl border border-line bg-panel p-2 shadow-2xl outline-none", className)}>{children}</P.Content></P.Portal></P.Root>
);

export function Notice({ tone = "info", title, children, action }: { tone?: "info" | "warn"; title?: string; children: React.ReactNode; action?: React.ReactNode }) {
  const I = tone === "warn" ? TriangleAlert : Info;
  return <div className={cn("flex gap-3 rounded-xl border p-4 text-sm", tone === "warn" ? "border-gold/40 bg-gold/[0.07]" : "border-line bg-raised/50")}><I className={cn("mt-0.5 size-[1.1rem] shrink-0", tone === "warn" ? "text-gold" : "text-dim")} aria-hidden /><div className="min-w-0 flex-1">{title && <p className="font-semibold">{title}</p>}<div className={cn(title && "mt-0.5 text-dim")}>{children}</div>{action && <div className="mt-3">{action}</div>}</div></div>;
}
export const Tag = ({ children, tone }: { children: React.ReactNode; tone?: "gold" | "pos" | "neg" }) => <span className={cn("inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold whitespace-nowrap", tone === "gold" ? "bg-gold/12 text-gold" : tone === "pos" ? "bg-pos/12 text-pos" : tone === "neg" ? "bg-neg/12 text-neg" : "bg-raised text-dim")}>{children}</span>;
export function Stepper({ value, onChange, min, max, label }: { value: number; onChange: (v: number) => void; min: number; max: number; label: string }) {
  const L = useL();
  return <div><span className="mb-1.5 block text-sm font-medium">{label}</span><div className="input flex items-center justify-between !px-1"><button type="button" className="grid size-10 place-items-center rounded-lg hover:bg-raised" disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={`${label}: ${L("kurang", "less")}`}><Minus className="size-4" /></button><NumberInput value={value} onChange={onChange} min={min} max={max} label={label} className="min-h-0 w-14 border-0 !px-0 [&_input]:text-center" /><button type="button" className="grid size-10 place-items-center rounded-lg hover:bg-raised" disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`${label}: ${L("tambah", "more")}`}><Plus className="size-4" /></button></div></div>;
}
