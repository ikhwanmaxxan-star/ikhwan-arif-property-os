"use client";

import { useState } from "react";
import { FileSpreadsheet } from "lucide-react";
import { toast } from "sonner";
import { today } from "@/lib/calc";

export function ExportButton({ className = "btn" }: { className?: string }) {
  const [busy, setBusy] = useState(false);
  const get = async () => {
    setBusy(true);
    try {
      const r = await fetch("/eksport");
      if (!r.ok || !r.headers.get("content-type")?.includes("spreadsheet")) throw new Error(`${r.status}`);
      const url = URL.createObjectURL(await r.blob()), a = document.createElement("a");
      a.href = url; a.download = `al-arf-records-${today()}.xlsx`; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      toast.success("Excel file downloaded");
    } catch (e) { console.warn(e); toast.error("The Excel file could not be made. Check your internet, or log in again."); }
    finally { setBusy(false); }
  };
  return <button type="button" className={className} disabled={busy} onClick={get}><FileSpreadsheet className="size-4" />{busy ? "Preparing…" : "Download Excel"}</button>;
}
