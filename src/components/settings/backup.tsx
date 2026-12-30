"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { readBackup } from "@/lib/backup";
import { createClient } from "@/lib/supabase/client";

export function BackupButton() {
  const [read, setRead] = useState<number | null>(null);
  const [photos, setPhotos] = useState<number | null>(null);
  async function download(media: boolean) {
    setRead(0);
    try {
      const db = createClient();
      const backup = await readBackup(db, setRead);
      if (media) setPhotos(0);
      const blob = media ? await (await import("@/lib/backup-media")).mediaArchive(db, backup, setPhotos)
        : new Blob([JSON.stringify(backup)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kuala_Lumpur" });
      Object.assign(document.createElement("a"), { href: url, download: `hartaos-backup-${day}.${media ? "zip" : "json"}` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      toast.success(`Backup downloaded: ${backup.records.toLocaleString("en-MY")} records`);
    } catch (e) {
      console.warn("[backup]", e);
      toast.error(media ? "No ZIP saved. Check your connection, photo files and available memory. You can still try a records-only backup." : "The backup could not be finished, so no file was saved. Check your connection and try again.");
    } finally { setPhotos(null); setRead(null); }
  }
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button size="sm" onClick={() => download(false)} disabled={read !== null}><Download />Download backup</Button>
      <Button size="sm" variant="outline" onClick={() => download(true)} disabled={read !== null}><Download />ZIP with photos</Button>
      {read !== null && <span role="status" className="flex items-center gap-2 text-sm">
        <Loader2 className="size-4 animate-spin" />{photos === null ? `${read.toLocaleString()} records read` : `${photos.toLocaleString()} photo files read`}
      </span>}
    </div>
  );
}
