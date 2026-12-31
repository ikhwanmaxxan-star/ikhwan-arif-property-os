"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { downloadZip } from "client-zip";
import { ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { day, today } from "@/lib/calc";
import { complete, counts, filePaths, isFull, type Manifest, type Tables } from "@/lib/full-backup";
import { createClient } from "@/lib/supabase/client";
import { ok } from "./ui";

const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");

/** Every record and file in one ZIP that the restore script can put back. */
export function FullBackup({ last }: { last: string | null }) {
  const [step, setStep] = useState<string | null>(null), router = useRouter();
  const make = async (videos: boolean) => {
    setStep("Reading records…");
    try {
      const db = createClient(), { data: who } = await db.auth.getUser();
      if (!who.user) throw new Error("Your session has ended. Log in again.");
      const tables = (await ok(db.rpc("backup_data"))) as Tables, paths = filePaths(tables, videos), full = isFull(tables, videos);
      const m: Manifest = { app: "al-arf-os", format: 1, made: new Date().toISOString(), user_id: who.user.id, tables: counts(tables), files: [], missing: [], videos };
      async function* parts() {
        yield { name: "data.json", input: JSON.stringify(tables) };
        for (const [i, path] of paths.entries()) {
          setStep(`Files collected: ${i} of ${paths.length}`);
          const { data } = await db.storage.from("files").download(path);
          if (!data) { m.missing.push(path); continue; }
          const body = await data.arrayBuffer();
          m.files.push({ path, bytes: body.byteLength, sha256: hex(await crypto.subtle.digest("SHA-256", body)) });
          yield { name: `files/${path}`, input: body };
        }
        yield { name: "manifest.json", input: JSON.stringify(m, null, 2) };
      }
      const blob = await downloadZip(parts()).blob();
      // Noted before the file opens: an iPhone can leave this page as soon as it does.
      if (full && complete(m)) await ok(db.from("settings").upsert({ user_id: who.user.id, last_backup: m.made }));
      const url = URL.createObjectURL(blob), a = document.createElement("a");
      a.href = url; a.download = `al-arf-full-backup-${today()}${complete(m) ? "" : "-INCOMPLETE"}.zip`; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 300_000);
      if (!complete(m)) { toast.error(`Files missing from this backup: ${m.missing.length}. Check your internet and make it again.`); return; }
      toast.success(full ? "Full backup downloaded" : "Backup without videos downloaded"); router.refresh();
    } catch (e) { console.warn(e); toast.error("The backup could not be made. Reload the page, check your internet and try again."); }
    finally { setStep(null); }
  };
  return (
    <section aria-label="Full backup" className="panel mb-5 max-w-xl p-5 sm:p-6">
      <h2 className="font-semibold">Full backup</h2>
      <p className="mt-1 text-sm text-dim">Every record and file in one ZIP that can be restored if the system is ever lost. Make one each week and keep it in a private place away from this device. It holds bank, staff and owner details.</p>
      <p className={`mt-3 text-sm ${last ? "text-dim" : "text-lamp"}`}>{last ? `Last full backup: ${day(new Date(Date.parse(last) + 288e5).toISOString().slice(0, 10))}` : "No full backup made yet"}</p>
      <div className="mt-4 flex flex-wrap gap-2"><button type="button" className="btn btn-main" disabled={step !== null} onClick={() => make(true)}><ShieldCheck className="size-4" />{step ?? "Download full backup"}</button>
        {step === null && <button type="button" className="btn" onClick={() => make(false)}>Leave out videos</button>}</div>
    </section>
  );
}
