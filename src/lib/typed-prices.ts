// Prices a person read on a property site and typed in, such as "690k, 720,000 1.2m". Nothing is collected from the sites.
export const MOST_PRICES = 15;
const UNIT: Record<string, number> = { k: 1e3, ribu: 1e3, m: 1e6, mil: 1e6, million: 1e6, juta: 1e6 };

/** Reads the prices, and gives back any words that are not one. A bare 690 is RM690,000 and a bare 1.2 is RM1.2 million, as agents write them. */
export function typedPrices(text: string): { prices: number[]; unclear: string[] } {
  const prices: number[] = [], unclear: string[] = [];
  const left = text.toLowerCase().replace(/([a-z]),/g, "$1 ").replace(/,(?!\d{3}(?!\d))/g, " ").replace(/(?<![\w.,])(?:rm\s*)?(\d{1,3}(?:,\d{3})+(?:\.\d{1,2})?|\d+(?:\.\d+)?)(?:\s*(k|ribu|million|mil|juta|m))?(?![\w.]*\w)(?!,\d)/g, (all, digits: string, unit?: string) => {
    const n = Number(digits.replace(/,/g, "")), value = Math.round(unit ? n * UNIT[unit] : n < 20 && digits.includes(".") ? n * 1e6 : n >= 50 && n < 10_000 && !digits.includes(",") ? n * 1e3 : n);
    if (value < 30_000 || value > 1e8) unclear.push(all.trim()); else if (!prices.includes(value)) prices.push(value);
    return " ";
  });
  unclear.push(...left.split(/[\s,;/|&+]+/).filter((w) => w && !/^(?:rm|and|dan|-|–)$/.test(w)));
  return { prices, unclear };
}
