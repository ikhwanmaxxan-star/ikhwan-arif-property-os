import { z } from "zod";
import * as C from "./constants";
import { fromLocalInput, normalizePhone } from "./format";

// Form fields arrive as strings; blanks become null so columns stay clean.
const blank = (v: unknown) => (v === undefined || v === null || (typeof v === "string" && v.trim() === "") ? null : v);
const numeric = (v: unknown) => {
  const b = blank(v);
  return typeof b === "string" ? Number(b.replace(/,|\s|^RM/gi, "")) : b;
};

const text = (max: number) =>
  z.preprocess(blank, z.string().trim().max(max, `Keep this under ${max} characters`).nullable());
const requiredText = (label: string, min: number, max: number) =>
  z.preprocess((v) => (typeof v === "string" ? v.trim() : ""),
    z.string().min(min, min > 1 ? `${label} needs at least ${min} characters` : `${label} is required`).max(max, `Keep this under ${max} characters`));
const number = (opts: { min?: number; max?: number; int?: boolean; positive?: boolean } = {}) => {
  let n = z.number({ error: "Enter a number" });
  if (opts.int) n = n.int("Enter a whole number");
  if (opts.positive) n = n.positive("Must be more than 0");
  if (opts.min !== undefined) n = n.min(opts.min, `Must be at least ${opts.min}`);
  n = n.max(opts.max ?? 999_999_999, "That number is too large");
  return z.preprocess(numeric, n.nullable());
};
const requiredNumber = (min: number, max: number) =>
  z.preprocess(numeric, z.number({ error: "Enter a number" }).min(min, `Must be at least ${min}`).max(max, `Must be at most ${max}`));
const choice = <T extends readonly [string, ...string[]]>(list: T) =>
  z.preprocess(blank, z.enum(list, { error: "Choose an option from the list" }).nullable());
const requiredChoice = <T extends readonly [string, ...string[]]>(list: T) =>
  z.preprocess(blank, z.enum(list, { error: "Choose an option" }));
const url = z.preprocess(
  blank,
  z.string().trim().max(1000).regex(/^https?:\/\/\S+$/i, "Enter a full link starting with https://").nullable(),
);
const email = z.preprocess(blank, z.email("Enter a valid email address").max(200).nullable());
const validPhone = (v: string) => /^[0-9+()\s-]+$/.test(v) && /^\d{8,15}$/.test(normalizePhone(v));
const phone = z.preprocess(blank, z.string().trim().max(30).refine(validPhone, "Enter a valid phone number").nullable());
export const requiredPhone = z.preprocess(
  (v) => (typeof v === "string" ? v.trim() : ""),
  z.string().min(1, "Phone number is required").max(30).refine((v) => !v || validPhone(v), "Enter a valid phone number, e.g. 012-345 6789"),
);
const isRealDay = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
const day = z.preprocess(blank, z.string().refine(isRealDay, "Enter a valid date").nullable());
const localDateTime = z.string({ error: "Choose a date and time" })
  .refine((v) => /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)), "Choose a valid date and time")
  .transform(fromLocalInput);
const dateTime = z.preprocess(blank, localDateTime.nullable());
const requiredDateTime = z.preprocess(blank, localDateTime);
const id = z.preprocess(blank, z.uuid().nullable());

export const uuid = z.uuid();

// Run cross-field rules even when other fields are invalid, so every problem shows at once.
const always = (payload: { value: unknown }) => typeof payload.value === "object" && payload.value !== null;

export const propertySchema = z
  .object({
    title: requiredText("Title", 3, 200),
    property_type: requiredChoice(C.PROPERTY_TYPES),
    category: requiredChoice(C.CATEGORIES),
    market_segment: requiredChoice(C.MARKET_SEGMENTS),
    transaction_type: requiredChoice(C.TRANSACTION_TYPES),
    property_status: requiredChoice(C.PROPERTY_STATUSES),
    listing_status: requiredChoice(C.LISTING_STATUSES),
    full_address: text(500),
    project_name: text(200),
    building_name: text(200),
    street: text(200),
    area: requiredText("Area", 1, 120),
    city: text(120),
    state: requiredChoice(C.STATES),
    postcode: z.preprocess(blank, z.string().trim().regex(/^\d{5}$/, "Postcode has 5 digits").nullable()),
    built_up_sqft: number({ positive: true }),
    land_sqft: number({ positive: true }),
    bedrooms: number({ int: true, min: 0, max: 50 }),
    bathrooms: number({ int: true, min: 0, max: 50 }),
    parking: number({ int: true, min: 0, max: 100 }),
    furnishing: choice(C.FURNISHINGS),
    condition: choice(C.CONDITIONS),
    tenure: choice(C.TENURES),
    title_type: choice(C.TITLE_TYPES),
    floor_level: text(30),
    maintenance_fee: number({ min: 0 }),
    asking_price: number({ positive: true }),
    expected_price: number({ positive: true }),
    market_value: number({ positive: true }),
    rental_price: number({ positive: true }),
    monthly_installment: number({ min: 0 }),
    owner_name: text(160),
    owner_phone: phone,
    owner_email: email,
    ownership_verification: requiredChoice(C.VERIFICATIONS),
    description: text(8000),
    video_url: url,
    maps_url: url,
    marketing_notes: text(4000),
    listing_source: choice(C.LISTING_SOURCES),
    date_added: z.preprocess(blank, z.string({ error: "Date added is required" }).refine(isRealDay, "Enter a valid date")),
    expiry_date: day,
  })
  .refine((v) => v.transaction_type === "For Rent" || v.asking_price !== null,
    { path: ["asking_price"], message: "Asking price is required for a sale listing", when: always })
  .refine((v) => v.transaction_type === "For Sale" || v.rental_price !== null,
    { path: ["rental_price"], message: "Rental price is required for a rental listing", when: always })
  .refine((v) => !v.expiry_date || !v.date_added || v.expiry_date >= v.date_added,
    { path: ["expiry_date"], message: "Expiry must be on or after the date added", when: always });

const yesNo = z.preprocess((v) => (v === "Yes" ? true : v === "No" ? false : null), z.boolean().nullable());
export const masterSchema = z.object({
  title: requiredText("Property name", 3, 200),
  project_name: text(200),
  category: choice(C.MASTER_CATEGORIES),
  subtype: text(100),
  transaction_type: requiredChoice(C.TRANSACTION_TYPES),
  full_address: text(500),
  street: text(200),
  area: text(120),
  district: text(120),
  city: text(120),
  state: choice(C.STATES),
  postcode: z.preprocess(blank, z.string().trim().regex(/^\d{5}$/, "Postcode has 5 digits").nullable()),
  maps_url: url,
  built_up_sqft: number({ positive: true }),
  land_sqft: number({ positive: true }),
  land_dimensions: text(40),
  bedrooms: number({ int: true, min: 0, max: 50 }),
  bathrooms: number({ int: true, min: 0, max: 50 }),
  parking: number({ int: true, min: 0, max: 100 }),
  floor_level: text(30),
  storeys: number({ min: 1, max: 99 }),
  furnishing: choice(C.FURNISHINGS),
  renovation: choice(C.RENOVATIONS),
  condition: choice(C.CONDITIONS),
  facing: text(60),
  lot_position: choice(C.LOT_POSITIONS),
  tenure: choice(C.TENURES),
  lease_expiry: number({ int: true, min: 1950, max: 2200 }),
  bumi_status: choice(C.BUMI_STATUSES),
  title_type: choice(C.TITLE_TYPES),
  asking_price: number({ positive: true }),
  rental_price: number({ positive: true }),
  maintenance_fee: number({ min: 0 }),
  advertised_market_value: number({ positive: true }),
  estimated_market_value: number({ positive: true }),
  negotiable: yesNo,
  agent_name: text(160),
  agency_name: text(160),
  agent_ren: text(40),
  agent_phone: phone,
  owner_direct: yesNo,
  coa_status: requiredChoice(C.COA_STATUSES),
  commission: text(200),
  ad_permission: requiredChoice(C.AD_PERMISSIONS),
  availability: requiredChoice(C.AVAILABILITIES),
  source_channel: text(160),
  source_url: url,
  posted_on: day,
  description: text(8000),
  video_url: url,
});

const leadBase = {
  full_name: requiredText("Name", 2, 160),
  phone: requiredPhone,
  whatsapp: phone,
  email,
  preferred_contact: requiredChoice(C.CONTACT_METHODS),
  source: requiredChoice(C.LEAD_SOURCES),
  classification: requiredChoice(C.CLASSIFICATIONS),
  status: requiredChoice(C.LEAD_STATUSES),
  remarks: text(4000),
};
// Only the active category's fields are written, so switching category never
// erases requirements recorded earlier.
export const leadSchema = z
  .discriminatedUnion("category", [
    z.object({
      ...leadBase,
      category: z.literal("Buyer"),
      preferred_location: text(300),
      preferred_property_type: choice(C.CATEGORIES),
      budget_min: number({ min: 0 }),
      budget_max: number({ min: 0 }),
      preferred_bedrooms: number({ int: true, min: 0, max: 50 }),
      preferred_bathrooms: number({ int: true, min: 0, max: 50 }),
      financing_status: choice(C.FINANCING_STATUSES),
      loan_eligibility: number({ min: 0 }),
      purchase_timeline: choice(C.TIMELINES),
    }),
    z.object({
      ...leadBase,
      category: z.literal("Owner"),
      owner_property_address: text(500),
      owner_property_type: choice(C.CATEGORIES),
      owner_asking_price: number({ min: 0 }),
      owner_outstanding_loan: number({ min: 0 }),
      owner_expected_price: number({ min: 0 }),
      owner_reason: text(500),
      owner_urgency: choice(C.LEVELS),
      owner_appointment_at: dateTime,
      owner_valuation_notes: text(4000),
    }),
    z.object({
      ...leadBase,
      category: z.literal("Tenant"),
      preferred_location: text(300),
      preferred_property_type: choice(C.CATEGORIES),
      budget_min: z.preprocess(() => null, z.null()),
      budget_max: number({ min: 0 }),
      move_in_date: day,
      rental_duration_months: number({ int: true, min: 1, max: 240 }),
      furnishing_preference: choice(C.FURNISHING_PREFERENCES),
    }),
  ], { error: "Choose a contact category" })
  .refine((v) => v.category !== "Buyer" || typeof v.budget_min !== "number" || typeof v.budget_max !== "number" || v.budget_min <= v.budget_max,
    { path: ["budget_max"], message: "Maximum must be at least the minimum budget", when: always });

export const taskSchema = z.object({
  title: requiredText("Title", 2, 200),
  description: text(4000),
  due_at: requiredDateTime,
  priority: requiredChoice(C.LEVELS),
  lead_id: id,
  property_id: id,
});

export const eventSchema = z
  .object({
    title: requiredText("Title", 2, 200),
    event_type: requiredChoice(C.EVENT_TYPES),
    starts_at: requiredDateTime,
    ends_at: requiredDateTime,
    location: text(300),
    notes: text(4000),
    lead_id: id,
    property_id: id,
  })
  .refine((v) => v.ends_at > v.starts_at, { path: ["ends_at"], message: "End must be after the start" });

export const activitySchema = z.object({
  lead_id: uuid,
  activity_type: requiredChoice(C.CONTACT_ACTIVITIES),
  direction: requiredChoice(C.DIRECTIONS),
  summary: requiredText("Summary", 1, 4000),
  occurred_at: requiredDateTime,
  property_id: id,
  new_status: choice(C.LEAD_STATUSES),
  next_follow_up: dateTime,
});

export const noteSchema = z.object({ lead_id: uuid, body: requiredText("Note", 1, 4000) });

export const linkSchema = z.object({
  property_id: z.uuid("Choose a property"),
  lead_id: z.uuid("Choose a lead"),
  relationship_type: requiredChoice(C.RELATIONSHIP_TYPES),
});

export const profileSchema = z.object({
  full_name: requiredText("Name", 2, 120),
  phone,
  agency_name: text(120),
  ren_number: text(40),
  loan_margin: requiredNumber(1, 100),
  loan_interest_rate: requiredNumber(0, 30),
  loan_tenure_years: z.preprocess(numeric, z.number({ error: "Enter a number" }).int("Enter whole years").min(1, "Must be at least 1").max(40, "Must be at most 40")),
});

const password = z.string().min(10, "Use at least 10 characters").max(72, "Use at most 72 characters");
export const signInSchema = z.object({ email: z.email("Enter a valid email address"), password: z.string().min(1, "Enter your password") });
export const joinSchema = z.object({ full_name: requiredText("Name", 2, 120).optional(), password });
export const signUpSchema = z.object({ full_name: requiredText("Name", 2, 120), email: z.email("Enter a valid email address"), password });
export const newPasswordSchema = z.object({ password, confirm: z.string() })
  .refine((v) => v.password === v.confirm, { path: ["confirm"], message: "Passwords do not match" });

/** First message per field, keyed by field name. */
export function fieldErrors(error: z.ZodError) {
  const out: Record<string, string> = {};
  for (const i of error.issues) {
    const k = String(i.path[0] ?? "form");
    out[k] ??= i.message;
  }
  return out;
}

const words = z.array(z.string().trim().min(1).max(80)).min(1).max(30);
const reqLevel = z.enum(["must", "prefer", "ignore"]);
/** Mirrors Criteria in src/lib/buyer.ts. The database refuses anything else as well. */
export const criteriaSchema = z.object({
  txn: z.enum(["For Sale", "For Rent"]),
  flex: z.number().min(0).max(50),
  states: z.array(z.enum(C.STATES)).max(16).optional(),
  reqs: z.array(z.union([
    z.object({ key: z.enum(["price_max", "price_min", "storeys", "bedrooms", "bathrooms", "parking", "built_up", "land", "bmv"]), level: reqLevel, value: z.number().min(0).max(1e10) }),
    z.object({ key: z.literal("location"), level: reqLevel, value: z.array(words).min(1).max(20) }),
    z.object({ key: z.enum(["category", "tenure", "bumi_status", "title_type", "renovation", "furnishing", "lot_position", "gated", "lrt", "mrt", "school", "hospital", "extended", "vacant", "keyword", "exclude"]), level: reqLevel, value: words }),
  ])).max(25).refine((r) => new Set(r.map((x) => x.key)).size === r.length, "Each requirement can appear once"),
});
export const buyerSchema = z.object({ name: requiredText("Name", 2, 160), phone: requiredPhone, message: z.string().max(4000), criteria: criteriaSchema, timeline: choice(C.TIMELINES), financing: choice(C.FINANCING_STATUSES) });
