"use client";

import { useState } from "react";
import { downloadZip } from "client-zip";
import { FolderDown } from "lucide-react";
import { toast } from "sonner";
import type { BackupFile } from "@/lib/backup";
import { today } from "@/lib/calc";

/** Collects the files in the browser, so a large project is not limited by the server. */
export function BackupButton({ files, no }: { files: BackupFile[]; no: number }) {
  const [done, setDone] = useState<number | null>(null), hasVideo = files.some((f) => f.video);
  const get = async (list: BackupFile[]) => {
    setDone(0);
    try {
      const failed: string[] = [];
      async function* entries() {
        let i = 0;
        for (const f of list) {
          if ("text" in f) yield { name: f.name, input: f.text };
          else {
            const body = f.url ? await fetch(f.url).then((r) => (r.ok && !r.redirected ? r.blob() : null)).catch(() => null) : null;
            if (body) yield { name: f.name, input: body }; else failed.push(f.name);
          }
          setDone(++i);
        }
        if (failed.length) yield { name: "FILES THAT FAILED.txt", input: `These files could not be downloaded:\r\n${failed.join("\r\n")}` };
      }
      const blob = await downloadZip(entries()).blob();
      if (failed.length === list.length) throw new Error("no files");
      const url = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = url; a.download = `al-arf-project-${no}-${today()}.zip`; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 300_000);
      if (failed.length) toast.error(`Files that failed and are not in the ZIP: ${failed.length}. Reload the page and try again.`); else toast.success("All files downloaded");
    } catch (e) { console.warn(e); toast.error("The ZIP could not be made. Reload the page, check your internet and try again."); }
    finally { setDone(null); }
  };
  if (!files.length) return <p className="text-sm text-dim">No photos, receipts or documents to save yet.</p>;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="btn" disabled={done !== null} onClick={() => get(files)}><FolderDown className="size-4" />{done === null ? `Download files (${files.length}, ZIP)` : `Files collected: ${done}…`}</button>
      {hasVideo && done === null && <button type="button" className="btn" onClick={() => get(files.filter((f) => !f.video))}>Without videos</button>}
    </div>
  );
}
