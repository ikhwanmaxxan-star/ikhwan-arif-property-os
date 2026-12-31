import { waLink, type Lang } from "./calc.ts";
import { en } from "./words.ts";

/** What the owner sets for a project's public sale page. */
export type Listing = { project_id: string; slug: string; open: boolean; title: string; price: number | null; beds: number | null; baths: number | null; sqft: number | null; about: string | null; lang: Lang; media: string[] };
/** What a visitor receives: the output of open_listing, with links to the picked files. */
export type Unit = {
  slug: string; title: string; area: string | null; type: string | null; sold: boolean; price: number | null; beds: number | null; baths: number | null; sqft: number | null; about: string | null; lang: Lang;
  company: string; phone: string | null; handle: string | null; logo_path: string | null; logo?: string; media: { kind: "before" | "after" | "video"; path: string | null; url: string | null; src?: string }[];
};

export const UNIT_WORDS = {
  en: { ask: "WhatsApp us", askSold: "Ask about similar houses", price: "Price", noPrice: "Ask us for the price", sold: "Sold", sale: "For sale", beds: "Bedrooms", baths: "Bathrooms", size: "Size", about: "About this house", drag: "See what changed", dragHint: "Drag the line to compare.", before: "Before", after: "After", photos: "Photos", old: "Before the renovation", videos: "Video", open: "Open photo", close: "Close", next: "Next photo", prev: "Previous photo", watch: "Watch the video", compare: "Compare before and after" },
  ms: { ask: "WhatsApp kami", askSold: "Tanya rumah lain yang serupa", price: "Harga", noPrice: "Hubungi kami untuk harga", sold: "Terjual", sale: "Untuk dijual", beds: "Bilik tidur", baths: "Bilik air", size: "Keluasan", about: "Tentang rumah ini", drag: "Lihat perubahannya", dragHint: "Gerakkan garisan untuk bandingkan.", before: "Sebelum", after: "Selepas", photos: "Gambar", old: "Sebelum diubah suai", videos: "Video", open: "Buka gambar", close: "Tutup", next: "Gambar seterusnya", prev: "Gambar sebelumnya", watch: "Tonton video", compare: "Bandingkan sebelum dan selepas" },
} as const;

/** A link part people can read, with a random end so two houses never share one. */
export function makeSlug(title: string, random = crypto.randomUUID().replace(/-/g, "").slice(0, 8)) {
  const words = title.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 48).replace(/^-+|-+$/g, "");
  return `${words || "house"}-${random}`;
}
export const unitPlace = (u: Pick<Unit, "area" | "type" | "lang">) => [u.area, u.type && (u.lang === "en" ? en(u.type) : u.type)].filter(Boolean).join(" · ");
/** Opens WhatsApp with a message that says which house it is about. */
export function askLink(u: Pick<Unit, "phone" | "title" | "sold" | "lang">, link: string) {
  const wa = waLink(u.phone);
  if (!wa) return null;
  const text = u.lang === "ms" ? (u.sold ? `Salam, saya nampak ${u.title} dah terjual. Ada rumah lain yang serupa?` : `Salam, saya berminat dengan ${u.title}. Boleh saya tahu lebih lanjut?`) : u.sold ? `Hi, I saw that ${u.title} is sold. Do you have a similar house?` : `Hi, I am interested in ${u.title}. Can you tell me more?`;
  return `${wa}?text=${encodeURIComponent(`${text}\n${link}`)}`;
}
