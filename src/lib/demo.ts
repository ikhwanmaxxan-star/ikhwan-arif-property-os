import type { Database } from "./database.types";
import { parseBuyer } from "./buyer.ts";

// Fictional records for Demo Mode. The areas are real; projects, agents, phone numbers and prices are made up.
type Listing = Database["public"]["Tables"]["master_listings"]["Insert"];
const AGENTS = ["Demo Agent Aina", "Demo Agent Farid", "Demo Agent Mei Ling", "Demo Agent Kumar", "Demo Agent Zul"].map((name, i) => ({ agent_name: name, agent_phone: `010-000 000${i + 1}` }));
const SOURCES = ["Demo Channel: Shah Alam & Klang", "Demo Channel: Klang Valley Subsale", "Demo Channel: Co-Agency KL", "Demo Channel: Rent & Room"];
const DST = "Double Storey Terrace", SST = "Single Storey Terrace", C = "Condominium", A = "Apartment", S = "Semi-Detached", B = "Bungalow", R = "Serviced Residence", F = "Flat", T = "Townhouse";
const F_ = "Freehold", L = "Leasehold", N = "Non-Bumi Lot", M = "Bumi Lot";
// project, area, type, price in RM thousand (rent when under 10), bed, bath, built-up, land, tenure, lot, extra words
type Seed = [string, string, string, number | null, number | null, number | null, number | null, number | null, string | null, string | null, string];
const SEEDS: Seed[] = [
  ["Laman Seroja", "Setia Alam", DST, 620, 4, 3, 1850, 1400, F_, N, "renovated corner extended"], ["Laman Seroja", "Setia Alam", DST, 635, 4, 3, 1850, 1300, F_, N, "partial gated"], ["Taman Melur Indah", "Setia Alam", DST, 588, 4, 3, 1700, 1300, null, N, "renovated"],
  ["Residensi Kayangan", "Setia Alam", C, 385, 3, 2, 950, null, F_, null, "furnished"], ["Laman Anggerik", "Setia Alam", S, 1180, 5, 4, 2900, 3200, F_, N, "gated"], ["Taman Cempaka Jaya", "Shah Alam", DST, 645, 4, 3, 1900, 1540, F_, N, "original school"],
  ["Taman Cempaka Jaya", "Shah Alam", DST, 598, 4, 3, 1800, 1540, L, N, "renovated"], ["Seksyen Mawar", "Shah Alam", SST, 460, 3, 2, 1100, 1400, L, M, "original"], ["Residensi Delima", "Shah Alam", A, 298, 3, 2, 880, null, L, null, "lrt"], ["Bukit Permai", "Shah Alam", B, 1980, 6, 6, 4800, 7200, F_, N, "renovated gated"],
  ["Taman Kenari", "Shah Alam", DST, 668, 4, 3, 1950, 1650, F_, N, "renovated end"], ["Taman Bayu Emas", "Klang", DST, 560, 4, 3, 1750, 1430, F_, N, "partial"], ["Taman Bayu Emas", "Klang", DST, 575, 4, 3, 1750, 1430, F_, null, "original"], ["Taman Sri Kenanga", "Klang", SST, 395, 3, 2, 1000, 1300, F_, N, "original"],
  ["Pangsapuri Teratai", "Klang", A, 235, 3, 2, 820, null, L, M, "original"], ["Bandar Puteri Laut", "Klang", S, 890, 5, 4, 2600, 3000, F_, N, "corner"], ["Taman Perwira", "Klang", DST, 520, 3, 3, 1600, 1300, L, N, "renovated"], ["Residensi Orkid", "Subang Jaya", C, 480, 3, 2, 1050, null, F_, null, "lrt furnished"],
  ["Residensi Orkid", "Subang Jaya", C, 495, 3, 2, 1100, null, F_, null, "lrt partial"], ["Menara Lestari", "Subang Jaya", R, 430, 2, 2, 780, null, L, null, "lrt furnished"], ["Taman Sejati", "Subang Jaya", DST, 890, 4, 3, 1900, 1650, F_, N, "renovated school"], ["Vista Palma", "Subang Jaya", C, 540, 3, 2, 1200, null, null, null, "vacant"],
  ["Taman Damai Jaya", "Petaling Jaya", DST, 1050, 4, 3, 2000, 1650, L, N, "renovated"], ["Kondo Saujana Hijau", "Petaling Jaya", C, 620, 3, 2, 1250, null, F_, null, "lrt"], ["Kondo Saujana Hijau", "Petaling Jaya", C, 2.4, 3, 2, 1250, null, F_, null, "furnished lrt"], ["Pangsapuri Melati", "Petaling Jaya", F, 220, 3, 1, 650, null, L, null, "original"],
  ["Taman Wawasan Hijau", "Puchong", DST, 610, 4, 3, 1750, 1400, L, N, "partial"], ["Taman Wawasan Hijau", "Puchong", DST, 640, 4, 3, 1800, 1400, F_, N, "renovated corner"], ["Residensi Kiara Puteri", "Puchong", C, 410, 3, 2, 1000, null, L, null, "lrt"], ["Lakeside Seri", "Puchong", T, 520, 3, 3, 1500, null, F_, null, "gated"],
  ["Taman Universiti Indah", "Bangi", DST, 595, 4, 3, 1800, 1540, F_, M, "corner renovated"], ["Taman Universiti Indah", "Bangi", DST, 570, 4, 3, 1750, 1300, F_, M, "partial"], ["Seksyen Kasturi", "Bangi", SST, 430, 3, 2, 1100, 1400, F_, null, "original"], ["Residensi Ilmu", "Bangi", A, 1.3, 3, 2, 900, null, L, null, "partial"],
  ["Taman Jati Permai", "Kajang", DST, 498, 4, 3, 1650, 1300, F_, N, "partial"], ["Taman Jati Permai", "Kajang", SST, 385, 3, 2, 1000, 1200, F_, N, "original"], ["Residensi Sungai Biru", "Kajang", C, 340, 3, 2, 980, null, F_, null, "mrt"], ["Residensi Sungai Biru", "Kajang", C, 1.6, 3, 2, 980, null, F_, null, "mrt furnished"],
  ["Lingkaran Teknik", "Cyberjaya", R, 350, 2, 2, 750, null, F_, null, "furnished"], ["Lingkaran Teknik", "Cyberjaya", R, 1.5, 2, 2, 750, null, F_, null, "furnished"], ["Garden Residensi Demo", "Cyberjaya", S, 1250, 5, 5, 3200, 3600, F_, N, "gated"], ["Taman Tasik Rawang Demo", "Rawang", DST, 420, 4, 3, 1600, 1300, F_, N, "original"],
  ["Taman Tasik Rawang Demo", "Rawang", DST, 438, 4, 3, 1650, 1300, L, N, "renovated"], ["Anggun Hijau", "Rawang", T, 360, 3, 2, 1300, null, null, null, ""], ["Kemuning Aman Demo", "Kota Kemuning", DST, 720, 4, 3, 2000, 1650, F_, N, "renovated gated"], ["Kemuning Aman Demo", "Kota Kemuning", S, 1420, 5, 5, 3300, 3500, F_, N, "corner gated"],
  ["Kemuning Vista Demo", "Kota Kemuning", C, 460, 3, 2, 1150, null, F_, null, "partial"], ["Damansara Rimba Demo", "Damansara", C, 780, 3, 3, 1400, null, F_, null, "mrt furnished"], ["Damansara Rimba Demo", "Damansara", C, 3.2, 3, 3, 1400, null, F_, null, "mrt furnished"], ["Bukit Rimba Demo", "Damansara", B, 3200, 6, 7, 5600, 8200, F_, N, "renovated gated"],
  ["Menara Seri Kota", "Bukit Jalil", R, 520, 3, 2, 1000, null, L, null, "lrt furnished"], ["Menara Seri Kota", "Wangsa Maju", R, 470, 3, 2, 950, null, L, null, "lrt partial"], ["Kondo Wangsa Demo", "Wangsa Maju", C, 1.75, 3, 2, 980, null, F_, null, "lrt furnished"], ["Kondo Cheras Demo", "Cheras", C, 430, 3, 2, 1020, null, F_, null, "mrt"],
  ["Taman Cheras Demo", "Cheras", DST, 780, 4, 3, 1800, 1500, F_, N, "renovated school"], ["Rumah Tanpa Harga", "Klang", DST, null, 4, null, null, 1430, F_, N, ""],
];
/** Rows that repeat an earlier one from another channel, and rows whose price then drops. */
const REPEATS: [number, number, number][] = [[0, 615, 1], [17, 480, 2], [26, 605, 3]];
export const DEMO_DROPS: [number, number][] = [[2, 625], [5, 690], [11, 590], [22, 1120], [30, 640], [47, 830]];

export function demoListings(now = Date.now()): { row: Listing; dropTo: number | null }[] {
  const make = ([project, area, category, price, bed, bath, bu, land, tenure, lot, x]: Seed, i: number): Listing => {
    const has = (w: string) => x.includes(w), rent = price != null && price < 10, rm = price == null ? null : Math.round(price * 1000), day = i % 9, at = new Date(now - day * 864e5 - (i % 7) * 36e5).toISOString();
    const words = [has("gated") && "gated and guarded", has("lrt") && "walking distance LRT", has("mrt") && "dekat MRT", has("school") && "dekat sekolah", has("extended") && "kitchen extended", has("vacant") && "vacant possession"].filter(Boolean).join(", ");
    const kl = ["Bukit Jalil", "Wangsa Maju", "Cheras"].includes(area);
    return {
      title: [has("corner") && "Corner Lot", category, project, area].filter(Boolean).join(" "), project_name: project, area, state: kl ? "Kuala Lumpur" : area === "Damansara" ? null : "Selangor", category, transaction_type: rent ? "For Rent" : "For Sale",
      asking_price: rent ? null : rm, rental_price: rent ? rm : null, bedrooms: bed, bathrooms: bath, built_up_sqft: bu, land_sqft: land, tenure, bumi_status: lot,
      renovation: has("renovated") ? "Renovated" : has("partial") && land ? "Partially Renovated" : has("original") ? "Original" : null, furnishing: has("furnished") ? "Fully Furnished" : has("partial") && !land ? "Partially Furnished" : null,
      lot_position: has("corner") ? "Corner Lot" : has("end") && !has("ext") ? "End Lot" : land ? "Intermediate" : null, availability: i % 3 === 0 ? "Available" : "Unverified", coa_status: i % 4 === 0 ? "Unknown" : "COA Allowed",
      description: `[DEMO] ${rent ? "UNTUK DISEWA" : "UNTUK DIJUAL"}: ${category} ${project}, ${area}.${words ? ` ${words}.` : ""}`, source_channel: SOURCES[rent ? 3 : i % 3], posted_on: at.slice(0, 10), created_at: at, demo: true, ...AGENTS[i % 5],
    };
  };
  const rows = SEEDS.map((s, i) => { const drop = DEMO_DROPS.find(([n]) => n === i), row = make(s, i); return drop ? { row: { ...row, asking_price: drop[1] * 1000 }, dropTo: row.asking_price! } : { row, dropTo: null }; });
  for (const [n, price, agent] of REPEATS) rows.push({ row: { ...make(SEEDS[n], n), asking_price: price * 1000, source_channel: SOURCES[agent % 3], ...AGENTS[(agent + 3) % 5] }, dropTo: null });
  return rows;
}

const BUYERS: [string, string, string, string][] = [
  ["Demo Buyer Ahmad", "Hot", "New", "WTB URGENT\n\nArea Shah Alam / Setia Alam / Klang\nDouble Storey Terrace\nBudget max RM650k\nFreehold only\nNon Bumi\nMin 4 bedrooms\nPrefer renovated\nLoan ready\nNak masuk dalam 3 bulan"],
  ["Demo Buyer Siti", "Warm", "Contacted", "Condo area Subang Jaya minimum 3 bilik bawah 500k walking distance LRT"], ["Demo Buyer Raj", "Hot", "Viewing Arranged", "Double storey Puchong bawah 650k 4 bilik, prefer freehold"],
  ["Demo Buyer Lim", "Warm", "Qualified", "Condo Petaling Jaya / Damansara max 800k 3 bilik, prefer fully furnished"], ["Demo Buyer Nurul", "Warm", "Follow-Up Required", "Corner lot Bangi 4 bilik renovated bawah 620k"],
  ["Demo Buyer Hafiz", "Cold", "New", "Rumah teres Kajang / Rawang budget 450k freehold"], ["Demo Buyer Jason", "Hot", "Negotiation", "Semi-D Kota Kemuning / Cyberjaya max 1.5 juta gated guarded freehold"],
  ["Demo Tenant Amir", "Warm", "Contacted", "Nak sewa condo Wangsa Maju max RM1800 3 bilik, kalau boleh fully furnished"],
];
export const demoBuyers = () => BUYERS.map(([full_name, classification, status, message], i) => ({ message, criteria: parseBuyer(message).criteria, lead: { full_name, phone: `010-000 01${String(i + 1).padStart(2, "0")}`, classification, status } }));

const POSTS = ["WTB Double Storey Shah Alam\nBudget RM600,000\nNon Bumi\nMinimum 4 bedrooms", "WTB condo Subang Jaya, budget 500k, 3 bilik, dekat LRT", "Buyer cash cari teres Klang bawah RM580k freehold", "WTB corner lot Bangi budget 620k 4 bilik",
  "Mencari condo Kajang bajet 350k 3 bilik dekat MRT", "WTB Semi-D Kota Kemuning max 1.5 juta freehold", "WTR condo Cyberjaya budget 1600 fully furnished", "WTB apartment Klang below 250k"];
export const demoPosts = () => POSTS.map((message, i) => ({ source_key: `demo:${i}`, message: `[DEMO] ${message}`, criteria: { ...parseBuyer(message).criteria }, agent_phone: `010-000 02${String(i + 1).padStart(2, "0")}`, source_channel: SOURCES[i % 3], posted_on: new Date(Date.now() - i * 864e5).toISOString().slice(0, 10) }));

/** Fictional completed sales and asking prices around some of the demo projects, so the radar has something to compare. */
export function demoMarket(now = Date.now()) {
  const above = [1.22, 1.05, 1.3, 0.97, 1.12, 1.19];
  return SEEDS.filter(([, area, , price, , , bu, land]) => area && price != null && price >= 10 && (bu || land)).slice(0, 18).flatMap(([scheme, area, category, price, , , bu, land, tenure], i) => [0, 1, 2, 3, 4, 5, 6].map((n) => {
    const asking = n > 3, size = 0.94 + ((n * 5 + i) % 7) * 0.02;
    return {
      source: asking ? "Asking" : "Transaction", source_name: asking ? "Demo portal" : "Demo sales data", source_key: `demo:${i}:${n}`, category, scheme, area, state: ["Bukit Jalil", "Wangsa Maju", "Cheras"].includes(area) ? "Kuala Lumpur" : "Selangor", tenure,
      land_sqft: land ? Math.round(land * size) : null, built_up_sqft: bu ? Math.round(bu * size) : null, price: Math.round(price! * above[i % 6] * size * (asking ? 1.06 : 1) * (0.98 + (n % 3) * 0.02)) * 1000,
      dated: new Date(now - (asking ? n * 9 : 40 + n * 55) * 864e5).toISOString().slice(0, 10),
    };
  }));
}
