import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Fund, Prices, SourceRecord } from "./types";
import { seedFunds } from "./registry";

/** On-device storage. The same shapes map to the tables in supabase/migrations for a later cloud version. */
interface Schema extends DBSchema {
  funds: { key: string; value: Fund };
  prices: { key: string; value: Prices };
  sources: { key: string; value: SourceRecord; indexes: { fund: string } };
}
let db: Promise<IDBPDatabase<Schema>> | null = null;
const open = () => (db ??= openDB<Schema>("wealth-lens", 1, {
  upgrade(d, _old, _new, tx) {
    d.createObjectStore("funds", { keyPath: "id" });
    d.createObjectStore("prices", { keyPath: "fundId" });
    d.createObjectStore("sources", { keyPath: "id" }).createIndex("fund", "fundId");
    for (const f of seedFunds) void tx.objectStore("funds").add(f);
  },
}));

export type Library = { funds: Fund[]; prices: Prices[]; sources: SourceRecord[] };
export async function loadLibrary(): Promise<Library> {
  const d = await open();
  const [funds, prices, sources] = await Promise.all([d.getAll("funds"), d.getAll("prices"), d.getAll("sources")]);
  return { funds, prices, sources };
}
/** One transaction, so a fund is never left with half an import. */
export async function saveLibrary(change: { funds?: Fund[]; prices?: Prices[]; sources?: SourceRecord[] }) {
  const tx = (await open()).transaction(["funds", "prices", "sources"], "readwrite");
  for (const f of change.funds ?? []) void tx.objectStore("funds").put(f);
  for (const p of change.prices ?? []) void tx.objectStore("prices").put(p);
  for (const s of change.sources ?? []) void tx.objectStore("sources").put(s);
  await tx.done;
}
export async function deleteFund(id: string) {
  const tx = (await open()).transaction(["funds", "prices", "sources"], "readwrite");
  void tx.objectStore("funds").delete(id); void tx.objectStore("prices").delete(id);
  for (const k of await tx.objectStore("sources").index("fund").getAllKeys(id)) void tx.objectStore("sources").delete(k);
  await tx.done;
}
export async function replaceLibrary(lib: Library) {
  const tx = (await open()).transaction(["funds", "prices", "sources"], "readwrite");
  void tx.objectStore("funds").clear(); void tx.objectStore("prices").clear(); void tx.objectStore("sources").clear();
  for (const f of lib.funds) void tx.objectStore("funds").put(f);
  for (const p of lib.prices) void tx.objectStore("prices").put(p);
  for (const s of lib.sources) void tx.objectStore("sources").put(s);
  await tx.done;
}
