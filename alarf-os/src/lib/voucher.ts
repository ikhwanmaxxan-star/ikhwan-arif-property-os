/** Voucher numbers and the amount in words. No imports, so the tests run it directly. */
export const METHODS = ["Pindahan bank", "DuitNow", "Tunai", "Cek"];
export const pv = (no: number) => `PV-${String(no).padStart(4, "0")}`;

const ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
function under1000(n: number): string {
  if (n >= 100) return [`${ONES[Math.floor(n / 100)]} hundred`, under1000(n % 100)].filter(Boolean).join(" ");
  return n < 20 ? ONES[n] : [TENS[Math.floor(n / 10)], ONES[n % 10]].filter(Boolean).join("-");
}
function words(n: number): string {
  const out: string[] = [];
  for (const [size, name] of [[1e9, "billion"], [1e6, "million"], [1e3, "thousand"]] as const) {
    const k = Math.floor(n / size); n %= size;
    if (k) out.push(`${under1000(k)} ${name}`);
  }
  return [...out, under1000(n)].filter(Boolean).join(" ");
}
/** 10000.5 → "Ringgit Malaysia ten thousand and fifty sen only" */
export function inWords(amount: number) {
  const sen = Math.round(amount * 100), rm = Math.floor(sen / 100), s = sen % 100;
  return `Ringgit Malaysia ${[rm || !s ? words(rm) || "zero" : "", s ? `${words(s)} sen` : ""].filter(Boolean).join(" and ")} only`;
}
