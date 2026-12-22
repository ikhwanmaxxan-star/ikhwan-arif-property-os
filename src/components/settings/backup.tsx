"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { readBackup } from "@/lib/backup";
import { createClient } from "@/lib/supabase/client";

export function BackupButton() {
  const [read, setRead] = useState<number | null>(null);
  async function download() {
    setRead(0);
    try {
      const backup = await readBackup(createClient(), setRead);
      const url = URL.createObjectURL(new Blob([JSON.stringify(backup)], { type: "application/json" }));
      const day = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Kuala_Lumpur" });
      Object.assign(document.createElement("a"), { href: url, download: `hartaos-backup-${day}.json` }).click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
      toast.success(`Backup downloaded: ${backup.records.toLocaleString("en-MY")} records`);
    } catch (e) {
      console.warn("[backup]", e);
      toast.error("The backup could not be finished, so no file was saved. Check your connection and try again.");
    } finally { setRead(null); }
  }
  return (
    <Button size="sm" onClick={download} disabled={read !== null}>
      {read === null ? <><Download />Download backup</> : <><Loader2 className="animate-spin" />{read.toLocaleString("en-MY")} records read</>}
    </Button>
  );
}
