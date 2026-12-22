"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Loader2, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { searchRecords } from "@/lib/actions/work";
import type { PickerOption } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Type-to-search picker for a lead or property. Submits the id through a hidden input. */
export function RecordPicker({ kind, name, label, initial, required, error }: {
  kind: "lead" | "property"; name: string; label: string; initial?: PickerOption | null; required?: boolean; error?: string;
}) {
  const id = useId();
  const [selected, setSelected] = useState<PickerOption | null>(initial ?? null);
  const [term, setTerm] = useState("");
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<PickerOption[] | null>(null);
  const [active, setActive] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    let stale = false;
    const t = setTimeout(async () => {
      const rows = await searchRecords(kind, term).catch(() => []);
      if (!stale) {
        setOptions(rows);
        setActive(0);
      }
    }, term ? 200 : 0);
    return () => {
      stale = true;
      clearTimeout(t);
    };
  }, [open, term, kind]);

  const choose = (o: PickerOption) => {
    setSelected(o);
    setOpen(false);
    setTerm("");
  };

  return (
    <div className="min-w-0 space-y-1.5" ref={box} onBlur={(e) => !box.current?.contains(e.relatedTarget) && setOpen(false)}>
      <Label htmlFor={id} className="text-[13px]">{label}{required && <span className="-ml-1 text-destructive" aria-hidden>*</span>}</Label>
      <input type="hidden" name={name} value={selected?.id ?? ""} />
      {selected ? (
        <div className="flex h-9 items-center gap-2 rounded-md border border-input bg-card pr-1 pl-3 text-sm">
          <span className="min-w-0 flex-1 truncate">{selected.label} <span className="text-muted-foreground">{selected.hint}</span></span>
          <button type="button" aria-label={`Clear ${label}`} className="rounded p-1.5 text-muted-foreground hover:bg-accent" onClick={() => { setSelected(null); requestAnimationFrame(() => input.current?.focus()); }}>
            <X className="size-4" />
          </button>
        </div>
      ) : (
        <div className="relative">
          <Input
            ref={input} id={id} className="bg-card" autoComplete="off" role="combobox" aria-expanded={open} aria-controls={`${id}-list`}
            aria-activedescendant={open && options?.length ? `${id}-${active}` : undefined} aria-invalid={error ? true : undefined}
            placeholder={kind === "lead" ? "Search name, phone or lead ID" : "Search title, location or property ID"}
            value={term} onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
            onChange={(e) => { setTerm(e.target.value); setOpen(true); }}
            onKeyDown={(e) => {
              if (e.key === "Escape" && open) { e.stopPropagation(); e.preventDefault(); setOpen(false); }
              if (!options?.length || !open) return;
              if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, options.length - 1)); }
              if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
              if (e.key === "Enter") { e.preventDefault(); choose(options[active]); }
            }}
          />
          {open && (
            <ul id={`${id}-list`} role="listbox" className="absolute z-50 mt-1 max-h-64 w-full overflow-auto rounded-md border bg-popover p-1 shadow-lg">
              {options === null && <li className="flex items-center gap-2 px-2 py-2 text-sm text-muted-foreground"><Loader2 className="size-4 animate-spin" />Searching</li>}
              {options?.length === 0 && <li className="px-2 py-2 text-sm text-muted-foreground">No {kind === "lead" ? "leads" : "properties"} found</li>}
              {options?.map((o, i) => (
                <li key={o.id} id={`${id}-${i}`} role="option" aria-selected={i === active}
                  className={cn("cursor-pointer rounded px-2 py-1.5 text-sm", i === active && "bg-accent")}
                  onMouseEnter={() => setActive(i)} onMouseDown={(e) => { e.preventDefault(); choose(o); }}>
                  <span className="block truncate font-medium">{o.label}</span>
                  <span className="block truncate text-xs text-muted-foreground">{o.hint}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
}
