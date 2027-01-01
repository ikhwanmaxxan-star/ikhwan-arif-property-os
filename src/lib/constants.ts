// Single source of truth for option lists. Each list mirrors a CHECK constraint
// in supabase/migrations; change both together.
export const PROPERTY_TYPES = ["Residential", "Commercial", "Land"] as const;
export const CATEGORIES = [
  "Apartment", "Condominium", "Serviced Apartment", "Flat", "Terrace House", "Semi-D",
  "Bungalow", "Townhouse", "Studio", "Land", "Shop House", "Other",
] as const;
export const MARKET_SEGMENTS = ["Subsale", "New Development"] as const;
export const TRANSACTION_TYPES = ["For Sale", "For Rent", "For Sale / Rent"] as const;
export const PROPERTY_STATUSES = ["Available", "Pending", "Reserved", "Sold", "Rented", "Withdrawn", "Expired"] as const;
export const LISTING_STATUSES = ["Active", "Draft", "Inactive"] as const;
/** Listing status after sale, withdrawal and expiry date are taken into account. */
export const EFFECTIVE_LISTING_STATUSES = ["Active", "Draft", "Inactive", "Expired", "Closed"] as const;
export const STATES = [
  "Kuala Lumpur", "Selangor", "Negeri Sembilan", "Putrajaya", "Johor", "Kedah", "Kelantan", "Labuan",
  "Melaka", "Pahang", "Perak", "Perlis", "Pulau Pinang", "Sabah", "Sarawak", "Terengganu",
] as const;
export const FURNISHINGS = ["Unfurnished", "Partially Furnished", "Fully Furnished"] as const;
export const CONDITIONS = ["New", "Excellent", "Good", "Fair", "Needs Renovation"] as const;
export const TENURES = ["Freehold", "Leasehold"] as const;
export const TITLE_TYPES = ["Strata Title", "Individual Title", "Master Title"] as const;
export const VERIFICATIONS = ["Not Verified", "In Progress", "Verified"] as const;
export const LISTING_SOURCES = ["Direct Owner", "Referral", "Co-Agency", "Developer", "Walk-in", "Online Enquiry", "Other"] as const;

export const LEAD_CATEGORIES = ["Owner", "Buyer", "Tenant"] as const;
export const CONTACT_METHODS = ["WhatsApp", "Phone Call", "SMS", "Email"] as const;
export const LEAD_SOURCES = [
  "Facebook Ads", "Facebook Marketplace", "PropertyGuru", "iProperty", "Mudah", "Referral",
  "Website", "Walk-in", "WhatsApp", "Other",
] as const;
export const CLASSIFICATIONS = ["Hot", "Warm", "Cold"] as const;
/** Where a lead from an owner ad stands. */
export const OWNER_STAGES = ["Raw", "KIV", "Genuine", "Pending Inspection", "Available", "Closed / Booked"] as const;
export const LEAD_STATUSES = [
  "New", "Contacted", "Qualified", "Viewing Arranged", "Negotiation", "Converted", "Lost", "Follow-Up Required",
] as const;
export const FINANCING_STATUSES = [
  "Not Started", "Checking Eligibility", "Pre-Approved", "Loan Approved", "Loan Rejected", "Cash Buyer",
] as const;
export const TIMELINES = [
  "Immediate", "Within 1 Month", "1-3 Months", "3-6 Months", "6-12 Months", "Over 12 Months", "Just Exploring",
] as const;
export const FURNISHING_PREFERENCES = ["Any", ...FURNISHINGS] as const;
export const LEVELS = ["High", "Medium", "Low"] as const;

export const CONTACT_ACTIVITIES = ["WhatsApp", "Call", "SMS", "Email", "Meeting", "Viewing"] as const;
export const DIRECTIONS = ["Outgoing", "Incoming"] as const;
export const EVENT_TYPES = ["Owner Appointment", "Buyer Viewing", "Property Inspection", "Follow-Up", "Other"] as const;
export const RELATIONSHIP_TYPES = ["Interested", "Viewing", "Offer Made", "Closed", "Not Interested", "Owner"] as const;

export const IMAGE_BUCKET = "property-images";
export const MAX_IMAGES = 30;

// Property Master List
export const MASTER_CATEGORIES = [
  "Condominium", "Apartment", "Serviced Residence", "Flat", "Studio",
  "Terrace House", "Single Storey Terrace", "Double Storey Terrace", "Triple Storey Terrace", "Townhouse", "Semi-Detached", "Bungalow",
  "Shoplot", "Office", "Commercial Property", "Factory", "Warehouse", "Industrial Property",
  "Land", "Residential Land", "Commercial Land", "Industrial Land", "Agricultural Land", "Other",
] as const;
/** The word shown for a status. It is stored as "Reserved"; the owner says "Booked". */
export const shown = (v: string) => (v === "Reserved" ? "Booked" : v);
export const AVAILABILITIES = ["Unverified", "Available", "Reserved", "Sold", "Rented", "Withdrawn", "Recheck Required"] as const;
export const COA_STATUSES = ["Unknown", "COA Allowed", "No COA", "Subject to Discussion"] as const;
export const AD_PERMISSIONS = ["Unknown", "Allowed", "Not Allowed", "Pending Approval"] as const;
export const LOT_POSITIONS = ["Intermediate", "End Lot", "Corner Lot"] as const;
export const RENOVATIONS = ["Original", "Partially Renovated", "Renovated"] as const;
export const BUMI_STATUSES = ["Bumi Lot", "Non-Bumi Lot", "Malay Reserve"] as const;

// Advertising
export const AD_PLATFORMS = ["Facebook", "PropertyGuru", "iProperty", "Mudah", "WhatsApp"] as const;
export type AdPlatform = (typeof AD_PLATFORMS)[number];
export const AD_STATUSES = ["Not Advertised", "Ready to Advertise", "Published", "Expired", "Removed"] as const;
export const VERIFY_DAYS = 14;
