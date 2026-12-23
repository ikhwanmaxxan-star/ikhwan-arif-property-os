/** Voucher numbers and the amount in words. No imports, so the tests run it directly. */
export const METHODS = ["Pindahan bank", "DuitNow", "Tunai", "Cek"];
export const pv = (no: number) => `PV-${String(no).padStart(4, "0")}`;

const ONES = ["", "satu", "dua", "tiga", "empat", "lima", "enam", "tujuh", "lapan", "sembilan"];
function under1000(n: number): string {
  if (n >= 100) return [n < 200 ? "seratus" : `${ONES[Math.floor(n / 100)]} ratus`, under1000(n % 100)].filter(Boolean).join(" ");
  if (n >= 20) return [`${ONES[Math.floor(n / 10)]} puluh`, ONES[n % 10]].filter(Boolean).join(" ");
  if (n >= 12) return `${ONES[n - 10]} belas`;
  return n === 11 ? "sebelas" : n === 10 ? "sepuluh" : ONES[n];
}
function words(n: number): string {
  const out: string[] = [];
  for (const [size, name] of [[1e9, "bilion"], [1e6, "juta"], [1e3, "ribu"]] as const) {
    const k = Math.floor(n / size); n %= size;
    if (k) out.push(size === 1e3 && k === 1 ? "seribu" : `${under1000(k)} ${name}`);
  }
  return [...out, under1000(n)].filter(Boolean).join(" ");
}
/** 10000.5 → "Ringgit Malaysia sepuluh ribu dan lima puluh sen sahaja" */
export function inWords(amount: number) {
  const sen = Math.round(amount * 100), rm = Math.floor(sen / 100), s = sen % 100;
  return `Ringgit Malaysia ${[rm || !s ? words(rm) || "kosong" : "", s ? `${words(s)} sen` : ""].filter(Boolean).join(" dan ")} sahaja`;
}
