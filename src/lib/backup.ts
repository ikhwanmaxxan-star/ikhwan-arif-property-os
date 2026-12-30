import type { createClient } from "@/lib/supabase/client";
import type { Database } from "@/lib/database.types";

type Table = keyof Database["public"]["Tables"];
/** Every table and what puts its rows in a fixed order. A new table does not compile until it is listed here. */
export const TABLES = {
  users: ["id"], import_jobs: ["id"], properties: ["id"], property_images: ["id"], leads: ["id"], lead_notes: ["id"], lead_activities: ["id"],
  property_lead_relationships: ["id"], follow_up_tasks: ["id"], calendar_events: ["id"], master_listings: ["id"], master_notes: ["id"], master_photos: ["id"],
  master_price_history: ["id"], master_availability_history: ["id"], master_pairs: ["listing_id", "other_id"], listing_sources: ["id"], agents: ["user_id", "phone_key"],
  advertising_records: ["id"], ad_templates: ["user_id", "platform"], buyer_searches: ["lead_id"], buyer_shortlist: ["lead_id", "listing_id"],
  wanted_posts: ["id"], deals: ["id"], market_records: ["id"], submissions: ["id"], telegram_channels: ["id"], saved_searches: ["id"], search_aliases: ["id"],
  assistant_ads: ["id"], assistant_blocked: ["id"], assistant_chats: ["id"], assistant_messages: ["id"],
  team_invites: null, // links that expire; members back up their own records
  telegram_bots: null, submission_links: null, board_links: null, lead_links: null, assistant_settings: null, // hold keys, which do not belong in a file: connect the bot, make the links and set up the assistant again
  market_official: null, // NAPIC's published sales are copied again from NAPIC
  valuations: null, // worked out again from the market records
  deal_grades: ["id"], deal_history: ["id"], deal_alerts: null, // notices are made again
} satisfies Record<Table, string[] | null>;

const PAGE = 1000;
type Row = Record<string, unknown>;

/** Reads every record the signed-in owner can see. Throws rather than return a copy with something missing. */
export async function readBackup(supabase: ReturnType<typeof createClient>, onProgress: (records: number) => void) {
  const tables: Record<string, Row[]> = {};
  let records = 0;
  for (const [name, keys] of Object.entries(TABLES)) {
    if (!keys) continue;
    const rows: Row[] = [];
    // With one key, each page starts after the last row read, so a record added meanwhile cannot shift the pages
    for (let more = true; more;) {
      let q = supabase.from(name as "leads").select("*").limit(PAGE);
      if (name === "market_records") q = q.eq("shared" as "id", "false");
      for (const k of keys) q = q.order(k as "id");
      if (keys.length > 1) q = q.range(rows.length, rows.length + PAGE - 1);
      else if (rows.length) q = q.gt(keys[0] as "id", String(rows.at(-1)![keys[0]]));
      const { data, error } = await q;
      if (error) throw new Error(`${name}: ${error.message}`);
      rows.push(...(data as Row[]));
      records += data.length;
      more = data.length > 0;
      onProgress(records);
    }
    tables[name] = rows;
  }
  return { app: "HartaOS", version: 1, created_at: new Date().toISOString(), records, tables };
}
