/**
 * Statuses, categories and other fixed choices are stored under their first, Malay names, which the database rules rely on.
 * `en` gives the name shown on screen and on paper. Anything typed by hand comes back unchanged.
 */
const EN: Record<string, string> = {
  "Untuk Dijual": "For Sale", Terjual: "Sold",
  Renovasi: "Renovation", "Bahan binaan": "Building materials", "Upah pekerja": "Labour", "Bayaran kepada owner": "Payment to owner", "Perabot & hiasan": "Furniture & decor", Guaman: "Legal fees", "Duti setem": "Stamp duty", "Komisen ejen": "Agent commission", "Faedah loan": "Loan interest", "Bil & penyelenggaraan": "Bills & maintenance", Cukai: "Tax", Pengiklanan: "Advertising", "Lain-lain": "Other",
  Geran: "Title deed",
  "Teres 1 tingkat": "Single-storey terrace", "Teres 2 tingkat": "Double-storey terrace", Kondominium: "Condominium", Banglo: "Bungalow", Kedai: "Shop", Tanah: "Land",
  "Pindahan bank": "Bank transfer", Tunai: "Cash", Cek: "Cheque",
  Elaun: "Allowance", Komisen: "Commission", "Kerja lebih masa": "Overtime", "KWSP (EPF)": "EPF (KWSP)", "PERKESO (SOCSO)": "SOCSO (PERKESO)", "SIP (EIS)": "EIS (SIP)", "PCB (cukai)": "PCB (income tax)", "KWSP majikan": "Employer EPF", "PERKESO majikan": "Employer SOCSO", "SIP majikan": "Employer EIS",
};
export const en = (stored: string) => (Object.hasOwn(EN, stored) ? EN[stored] : stored);
/** 1 → "1 day", 3 → "3 days" */
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
