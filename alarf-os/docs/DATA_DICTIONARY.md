# Data dictionary

Postgres on Supabase. Every table in `public` has row level security with the policy "owner only": a row is visible to the user in `user_id`. Money is `numeric(14,2)` in ringgit; dates are Malaysian calendar dates.

| Table | One row is | Main columns | Linked to |
|---|---|---|---|
| `projects` | a house | `no`, `name`, `area`, `address`, `property_type`, `status`, `deal_price` (net price), `target_price`, `sale_price`, `reno_budget`, `agent_fee`, `snp_fee`, `mutual_fee`, and the dates `deal_date`, `agreement_signed`, `agreement_end`, `poa_signed`, `poa_end`, `ready_date`, `listed_date`, `sold_date`, `spa_date`, `loan_date`, `paid_date` | `owners` |
| `owners` | a house owner | `name`, `phone`, `email`, `notes` | |
| `expenses` | a project cost | `spent_on`, `category`, `amount`, `advance` (comes off the net price), `paid_to`, `receipt_path`, `no_receipt` | `projects` |
| `vouchers` | a payment voucher | `no`, `paid_on`, `amount`, payee details, `method`, `slip_path`, `voided_at`, `void_reason` | `projects`, `expenses` |
| `voucher_counter` | the last voucher number | `last` | |
| `media` | a photo or video | `kind` (before, after, video), `path` or `url`, `caption` | `projects` |
| `documents` | a project file | `kind`, `name`, `path` | `projects` |
| `listings` | a public sale page | `slug`, `open`, `title`, `price`, `beds`, `baths`, `sqft`, `about`, `lang`, `media` | `projects` |
| `staff` | an employee | name, position, `basic`, statutory and bank numbers, `active` | |
| `payslips` | a month's pay | `no`, `month`, a copy of the staff details, `earnings`, `deductions`, `employer`, `gross`, `net`, `voided_at` | `staff` |
| `entries` | company money outside projects | `on_date`, `ledger`, `amount`, `tax` (full, half, check, asset, none), `account` (Bank, Cash), `party`, `receipt_path`, `no_receipt` | |
| `settings` | company details | contact, bank, `logo_path`, `targets` (profit by year), `fy_start` | |
| `push_devices` | a phone that gets reminders | `endpoint`, keys | |

**Stored values.** `status`: `Deal`, `Reno`, `Untuk Dijual` (for sale), `Terjual` (sold). Older categories are in Malay and are translated on screen.

**View.** `project_summary` adds to each project: `spent`, `advance`, `reno_spent`, `agent_spent`, `legal_spent`, owner name and phone, and the cover photo.

**Deleting.** Deleting a project deletes its expenses, vouchers, photos, documents and sale page. An owner is kept, and deleting an owner only unlinks the project.

**Rules in the database.** Sold needs a price and a date; sale steps cannot come before the booking; agreements cannot end before they are signed; vouchers stay within their expense; cancelled vouchers and payslips cannot be changed.

**Functions.** `enforce_single_owner` and `is_registration_open` (one account), `open_listing` and `is_listed_file` (public sale page), `reminder_data` (missing records), `push_key`, `push_test`, `push_jobs`, `push_forget` (phone messages). A private schema holds the message keys.

**Files.** One private bucket, `files`. Links expire after a day.

**Job.** `nightly reminder` runs at 14:00 UTC, 10 pm in Malaysia.
