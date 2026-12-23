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
        if (failed.length) yield { name: "FAIL YANG GAGAL.txt", input: `Fail ini tak dapat dimuat turun:\r\n${failed.join("\r\n")}` };
      }
      const blob = await downloadZip(entries()).blob();
      if (failed.length === list.length) throw new Error("no files");
      const url = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = url; a.download = `al-arf-projek-${no}-${today()}.zip`; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 300_000);
      if (failed.length) toast.error(`${failed.length} fail gagal dan tiada dalam ZIP. Muat semula halaman dan cuba lagi.`); else toast.success("Semua fail dah dimuat turun");
    } catch (e) { console.warn(e); toast.error("ZIP gagal dibuat. Muat semula halaman, semak internet dan cuba lagi."); }
    finally { setDone(null); }
  };
  if (!files.length) return <p className="text-sm text-dim">Belum ada gambar, resit atau dokumen untuk disimpan.</p>;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" className="btn" disabled={done !== null} onClick={() => get(files)}><FolderDown className="size-4" />{done === null ? `Muat turun ${files.length} fail (ZIP)` : `Mengumpul ${done} fail…`}</button>
      {hasVideo && done === null && <button type="button" className="btn" onClick={() => get(files.filter((f) => !f.video))}>Tanpa video</button>}
    </div>
  );
}
