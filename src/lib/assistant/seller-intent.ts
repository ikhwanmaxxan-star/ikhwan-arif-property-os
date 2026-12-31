// These are self-reported answers, never proof of ownership or a CRM stage.
export const salePlans = [
  { label: "Secepat mungkin", priority: "Hot" },
  { label: "1–3 bulan", priority: "Warm" },
  { label: "3–6 bulan", priority: "KIV" },
  { label: "Semak harga sahaja", priority: "Cold" },
] as const;
export const sellerRoles = ["Pemilik", "Wakil diberi kuasa"] as const;
export const adVariants = ["harga", "masa", "video"] as const;
export const creativeLabel = (key: unknown) => adVariants.find(v => v === key) ?? "";

// Existing ad_lead appends a new note line for a returning number. Keep one
// human-readable line per submission, within its 300 character input limit.
export function sellerNote(area: string, role: unknown, plan: unknown, ad: unknown) {
  const timeline = salePlans.find(p => p.label === plan);
  const who = sellerRoles.find(r => r === role);
  if (!who || !timeline) return null;
  const source = creativeLabel(ad);
  return area.trim().replace(/\s+/g, " ") + " [Jual · " + who + " · " + timeline.label + (source ? " · " + source : "") + "]";
}

export function readSellerNote(note: string) {
  let role = "", timeline = "", priority = "", creative = "";
  const areas = new Set<string>();
  for (const line of note.split(/\r?\n/)) {
    const start = line.lastIndexOf(" [Jual · ");
    const [tag, person, period, ad, extra] = line.slice(start + 2, -1).split(" · ");
    const item = salePlans.find(p => p.label === period);
    if (start > 0 && line.endsWith("]") && tag === "Jual" && item &&
        sellerRoles.some(r => r === person) && (ad === undefined || creativeLabel(ad)) && extra === undefined) {
      areas.add(line.slice(0, start).trim());
      role = person;
      timeline = item.label;
      priority = item.priority;
      creative = creativeLabel(ad);
    } else if (line.trim()) areas.add(line.trim());
  }
  return { area: [...areas].join(" · "), role, timeline, priority, creative };
}
