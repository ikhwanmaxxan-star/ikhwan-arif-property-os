"use client";

import { Copy as CopyIcon } from "lucide-react";
import { toast } from "sonner";
import { Field } from "./ui";

/** What the poster maker and the video maker share. */
export type Pickable = { id: string; no: number; name: string; status: string };
export const loadImage = (src: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => ok(i); i.onerror = no; i.src = src; });

export function saveFile(f: File) { const a = document.createElement("a"); a.href = URL.createObjectURL(f); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 60_000); }
export async function shareFile(f: File, text: string) {
  try { if (navigator.canShare?.({ files: [f] })) await navigator.share({ files: [f], text }); else { saveFile(f); toast("This device cannot share directly, so the file was downloaded."); } }
  catch (e) { if ((e as Error).name !== "AbortError") toast.error("Could not share. Use Download."); }
}

export function ProjectPicker({ id, projects, go }: { id: string; projects: Pickable[]; go: (id: string) => void }) {
  return <Field label="Project"><select value={id} onChange={(e) => go(e.target.value)} className="field">{projects.map((x) => <option key={x.id} value={x.id}>Project {x.no}, {x.name}{x.status === "Terjual" ? " (sold)" : ""}</option>)}</select></Field>;
}
export function Choice<T extends string>({ label, items, value, set }: { label: string; items: readonly (readonly [T, string, ...unknown[]])[]; value: T; set: (v: T) => void }) {
  return <div role="group" aria-label={label}><p className="mb-1.5 text-sm font-medium">{label}</p><div className="flex flex-wrap gap-1 rounded-3xl bg-panel p-1">{items.map(([k, l]) => <button key={k} type="button" aria-pressed={value === k} onClick={() => set(k)} className="chip flex-1 justify-center">{l}</button>)}</div></div>;
}
export function CaptionBox({ text }: { text: string }) {
  return <section className="panel mt-6 p-5 sm:p-6"><div className="mb-2 flex items-center justify-between"><h2 className="font-bold">Caption</h2><button type="button" className="btn" onClick={() => navigator.clipboard.writeText(text).then(() => toast.success("Caption copied"), () => toast.error("Could not copy. Select the text and copy it yourself."))}><CopyIcon className="size-4" />Copy</button></div><p data-testid="caption" className="text-sm whitespace-pre-wrap">{text}</p></section>;
}
