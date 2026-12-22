import type { Database } from "./database.types";

type T = Database["public"]["Tables"];
type V = Database["public"]["Views"];

export type Profile = T["users"]["Row"];
export type PropertyRow = T["properties"]["Row"];
export type LeadRow = T["leads"]["Row"];
export type TaskRow = T["follow_up_tasks"]["Row"];
export type EventRow = T["calendar_events"]["Row"];
export type NoteRow = T["lead_notes"]["Row"];
export type ActivityRow = T["lead_activities"]["Row"];
export type ImageRow = T["property_images"]["Row"];

// Postgres reports every view column as nullable; the base columns are not.
export type Property = PropertyRow & {
  effective_status: string;
  effective_listing_status: string;
  main_image_path: string | null;
};
export type Lead = LeadRow & Pick<V["leads_view"]["Row"], "next_follow_up_at" | "last_contact_at"> & { needs_follow_up: boolean };
export type Task = TaskRow & { due_date: string; effective_status: string } & Pick<
  V["follow_up_tasks_view"]["Row"],
  "lead_name" | "lead_code" | "lead_phone" | "lead_whatsapp" | "property_title" | "property_code"
>;
export type SignedImage = Pick<ImageRow, "id" | "is_main" | "storage_path"> & { url: string; thumb: string };
export type PickerOption = { id: string; label: string; hint: string };

// ad_ready is a database function that the type generator lists as a column
export type MasterRow = Omit<T["master_listings"]["Row"], "ad_ready">;
/** The columns search_master() returns for each result. */
export type MasterHit = Pick<MasterRow, "id" | "code" | "property_id" | "title" | "project_name" | "area" | "city" | "state" | "built_up_sqft" | "land_sqft"
  | "land_dimensions" | "bedrooms" | "bathrooms" | "parking" | "tenure" | "furnishing" | "lot_position" | "category" | "transaction_type" | "asking_price" | "rental_price"
  | "previous_price" | "price_per_sqft" | "agent_name" | "agent_phone" | "owner_direct" | "coa_status" | "ad_permission" | "availability"
  | "source_channel" | "source_url" | "listed_on" | "is_favourite" | "archived"> & { kind: "Own" | "Co-Agent"; main_image_path: string | null; same_count: number; ads: string[] | null; bmv: number | null; bmv_confidence: string | null };
export type SavedSearch = Pick<T["saved_searches"]["Row"], "id" | "name" | "query">;

export type Result<T = undefined> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

export type AssistantChat = T["assistant_chats"]["Row"];
export type AssistantMessage = T["assistant_messages"]["Row"];
export type AssistantSettings = T["assistant_settings"]["Row"];
