// Campaign labels identify the ad link, not the person who clicked it.
export type SellerSource = { code: "BTP-A" | "BTP-B"; adId: string };

export function sellerSource(code: unknown, adId: unknown): SellerSource | null {
  if (code !== "BTP-A" && code !== "BTP-B") return null;
  // Preserve long IDs as text. Previews may still contain literal Meta macros.
  return { code, adId: typeof adId === "string" && /^\d{5,24}$/.test(adId) ? adId : "" };
}

const centre = [3.101645, 101.710386] as const; // Same drop pin as the BTP ad set.
const rad = Math.PI / 180;

export function distanceKm(pin: unknown): number | null {
  if (typeof pin !== "string" || pin.length > 110) return null;
  const match = /^([+-]?\d{1,2}(?:\.\d+)?)\s*,\s*([+-]?\d{1,3}(?:\.\d+)?)$/.exec(pin.trim());
  if (!match) return null;
  const lat = Number(match[1]), lng = Number(match[2]);
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  const h = Math.sin((lat - centre[0]) * rad / 2) ** 2 +
    Math.cos(centre[0] * rad) * Math.cos(lat * rad) * Math.sin((lng - centre[1]) * rad / 2) ** 2;
  return 12742.0176 * Math.asin(Math.sqrt(Math.min(1, h)));
}

export type Answers = { role?: unknown; state?: unknown; timing?: unknown; pin?: unknown };
export function qualify(a: Answers) {
  if (a.role !== "owner" && a.role !== "joint") return "Borang ini khusus untuk pemilik atau pemilik bersama.";
  if (a.state !== "kl" && a.state !== "sg") return "Pilih rumah di KL atau Selangor dalam kawasan khidmat kami.";
  if (a.timing !== "soon" && a.timing !== "later") return "Borang ini untuk pemilik yang sedia mula menjual dalam 90 hari.";
  const km = distanceKm(a.pin);
  if (km === null) return "Salin koordinat pin rumah dalam bentuk latitud, longitud.";
  if (km > 10) return "Rumah ini di luar kawasan khidmat kempen ini. Terima kasih atas minat anda.";
  return { km, state: a.state === "kl" ? "KL" : "Selangor", role: a.role === "owner" ? "Pemilik" : "Pemilik bersama",
    timing: a.timing === "soon" ? "0-30 hari" : "31-90 hari" };
}

// Keep the existing RPC. Send a short, searchable note without the coordinates or raw URL.
export function sellerNote(source: SellerSource, answers: Answers, area: string) {
  const checked = qualify(answers);
  if (typeof checked === "string") return { error: checked };
  if (area.trim().length < 3 || area.length > 120) return { error: "Isi nama taman atau projek (3 hingga 120 aksara)." };
  const tag = source.code + (source.adId ? " / " + source.adId : "");
  const about = "[" + tag + "] " + area.trim().replace(/\s+/g, " ") + ", " + checked.state +
    " • " + checked.km.toFixed(3) + " km • " + checked.role + " • " + checked.timing;
  return { about };
}
