"use client";
import { Download, LoaderCircle, Printer, Share2 } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { today } from "@/lib/format";
import { saveBlob } from "@/lib/png";
import { useL, useSims, useStore, useWindow } from "@/lib/store";
import { useGoalNames } from "./goals";
import { Field, Modal, Notice } from "./ui";

export function Report({ onClose }: { onClose: () => void }) {
  const { settings, session, set, lib, demo, series } = useStore(), rows = useSims(), w = useWindow(), L = useL(), names = useGoalNames();
  const [busy, setBusy] = useState(false), [pdf, setPdf] = useState<File | null>(null);
  const make = async () => {
    if (!w) return;
    setBusy(true);
    try { const { buildReport } = await import("@/lib/pdf"); const g = session.goal; const blob = await buildReport({ settings, session, rows, window: w, series, sources: lib.sources, demo, goalName: g.kind === "custom" && g.label ? g.label : names[g.kind] }); setPdf(new File([blob], `wealth-lens-${demo ? "demo-" : ""}${today()}.pdf`, { type: "application/pdf" })); }
    catch (e) { console.error(e); toast.error(L("Laporan tidak dapat dibuat. Cuba lagi.", "The report could not be created. Try again.")); } finally { setBusy(false); }
  };
  const canShare = !!pdf && typeof navigator.canShare === "function" && navigator.canShare({ files: [pdf] });
  const print = () => { const u = URL.createObjectURL(pdf!), v = window.open(u, "_blank"); if (!v) toast.error(L("Benarkan tetingkap timbul untuk mencetak, atau muat turun PDF.", "Allow pop-ups to print, or download the PDF.")); else v.addEventListener("load", () => setTimeout(() => { try { v.print(); } catch { /* The viewer's own print button still works. */ } }, 400)); setTimeout(() => URL.revokeObjectURL(u), 300000); };
  return <Modal open onClose={onClose} title={L("Laporan PDF", "PDF report")} note={L("Laporan A4 mengikut dana, simulasi dan matlamat semasa.", "An A4 report of the current funds, simulation and goal.")}>
    <div className="space-y-5">
      {!pdf ? <><Field label={L("Nama klien (pilihan)", "Client name (optional)")} note={L("Tidak disimpan. Hilang apabila sesi ditetapkan semula atau aplikasi ditutup.", "Not saved. Removed when the session is reset or the app is closed.")}><input className="input" autoComplete="off" maxLength={80} value={session.client} onChange={(e) => set({ client: e.target.value })} /></Field>
        {demo && <Notice tone="warn">{L("Laporan ini menggunakan data rekaan dan akan bertanda DEMO pada setiap halaman.", "This report uses fictional data and is marked DEMO on every page.")}</Notice>}
        {settings.compliance.status !== "approved" && <Notice>{L("Semakan pematuhan belum diluluskan. Laporan menyatakan ia untuk perbincangan individu sahaja.", "The compliance review is not approved. The report states it is for individual discussion only.")}</Notice>}
        <button type="button" className="btn btn-main w-full" disabled={busy || !w} onClick={make}>{busy && <LoaderCircle className="size-4 animate-spin" />}{busy ? L("Menyediakan…", "Preparing…") : L("Jana laporan PDF", "Generate PDF report")}</button></>
        : <><p className="text-sm text-dim" role="status">{L("Laporan sedia", "Report ready")} · {pdf.name} · {Math.max(1, Math.round(pdf.size / 1024))} KB</p>
          <div className="grid gap-2 sm:grid-cols-3"><button type="button" className="btn btn-main" onClick={() => saveBlob(pdf, pdf.name)}><Download className="size-4" />{L("Muat turun", "Download")}</button><button type="button" className="btn" onClick={print}><Printer className="size-4" />{L("Cetak", "Print")}</button>{canShare && <button type="button" className="btn" onClick={() => navigator.share({ files: [pdf], title: "Wealth Lens" }).catch((e: Error) => { if (e.name !== "AbortError") toast.error(L("Perkongsian gagal. Muat turun PDF sebagai ganti.", "Sharing failed. Download the PDF instead.")); })}><Share2 className="size-4" />{L("Kongsi", "Share")}</button>}</div>
          {!canShare && <p className="text-xs text-dim">{L("Pelayar ini tidak menyokong perkongsian terus. Muat turun, kemudian lampirkan dalam WhatsApp.", "This browser cannot share directly. Download it, then attach it in WhatsApp.")}</p>}
          <button type="button" className="btn btn-ghost w-full" onClick={() => setPdf(null)}>{L("Ubah dan jana semula", "Change and generate again")}</button></>}
    </div></Modal>;
}
