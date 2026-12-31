# Data dictionary

Postgres on Supabase. Every table in `public` has row level security with the policy "owner only": a row is visible to the user in `user_id`. Money is `numeric(14,2)` in ringgit; dates are Malaysian calendar dates.

| Table | One row is | Main columns | Linked to |
|---|---|---|---|
| `projects` | a house | `responsible_id` (staff; empty: the owner of the company), `no`, `name`, `area`, `address`, `property_type`, `status`, `deal_price` (net price), `target_price`, `sale_price`, `reno_budget`, `agent_fee`, `snp_fee`, `mutual_fee`, and the dates `deal_date`, `agreement_signed`, `agreement_end`, `poa_signed`, `poa_end`, `ready_date`, `listed_date`, `sold_date`, `spa_date`, `loan_date`, `paid_date`, `closed_on`; `done_costs` (expected costs with nothing more to pay: reno, agent, legal), `archived_at` | `owners` |
| `owners` | a house owner | `name`, `phone`, `email`, `notes` | |
| `expenses` | a project cost | `spent_on`, `category`, `amount`, `advance` (comes off the net price), `refund` (money returned, counted as minus), `paid_to`, `receipt_path`, `no_receipt`, `voided_at`, `void_reason` | `projects` |
| `vouchers` | a payment voucher | `no`, `paid_on`, `amount`, payee details, `method`, `slip_path`, `voided_at`, `void_reason` | `projects`, `expenses` |
| `voucher_counter` | the last voucher number | `last` | |
| `sale_money` | money moved in a sale | `kind` (in: from the buyer, refund: to the buyer, owner: to the owner), `on_date`, `amount`, `reference`, `receipt_path`, `voided_at`, `void_reason` | `projects` |
| `duplicate_reviews` | two records confirmed as separate costs | `a`, `b` (record ids, smaller first) | |
| `media` | a photo or video | `kind` (before, after, video), `path` or `url`, `caption` | `projects` |
| `documents` | a project file | `kind`, `name`, `path` | `projects` |
| `listings` | a public sale page | `slug`, `open`, `title`, `price`, `beds`, `baths`, `sqft`, `about`, `lang`, `media` | `projects` |
| `staff` | an employee | name, position, `basic`, statutory and bank numbers, `active` | |
| `payslips` | a month's pay | `no`, `month`, a copy of the staff details, `earnings`, `deductions`, `employer`, `gross`, `net`, `voided_at` | `staff` |
| `entries` | company money outside projects | `on_date`, `ledger`, `amount`, `tax` (full, half, check, asset, none), `account` (Bank, Cash, Director: paid personally by the director), `party`, `receipt_path`, `no_receipt`, `voided_at`, `void_reason` | |
| `settings` | company details | contact, bank, `logo_path`, `targets` (profit by year), `fy_start`, `incorporated_on`, `calendar_from`, `cp204`, `last_backup` | |
| `tasks` | something to do for a house | `title`, `notes`, `due_on`, `staff_id` (empty: the owner of the company), `done_at` | `projects`, `staff` |
| `activity` | one line of history, written by triggers only | `at`, `subject` (the table), `action` (added, changed, cancelled, removed, done, reopened), `detail` (names, amounts, and old and new values) | `projects` |
| `filings` | a legal date acted on, or a date the owner added | `key`, `title` (own dates only), `due_on`, `done_on`, `skipped`, proof | |
| `company_files` | a company paper | kind, name, number, `expires_on`, `replaced` | |
| `push_devices` | a phone that gets reminders | `endpoint`, keys | |

**Cash flow (migration 19).** `cash_checks`: one real balance a day, with the balances expected for the 365 days after it, to compare later. `cash_plans`: payments the owner expects; `times_done` moves a monthly one on, and a cancelled one stays. `settings.cash`: reserve, warnings, usual lengths of time and chosen dates (`Rules` in `src/lib/cash.ts`). None of these is a record of money moved.

**Stored values.** `status`: `Deal`, `Reno`, `Untuk Dijual` (for sale), `Terjual` (sold). Older categories are in Malay and are translated on screen.

**View.** `project_summary` adds to each project: `spent`, `advance`, `reno_spent`, `agent_spent`, `legal_spent`, `finance_spent`, `holding_spent`, `marketing_spent`, `first_spent`, `received`, `receipts` (number of payments), `owner_settled`, owner name and phone, and the cover photo.

**Totals.** Cancelled rows are left out and refunds are taken off.

**Deleting.** Expenses, vouchers, entries, sale money and payslips cannot be deleted, not even by the database owner: the trigger `keep_record` stops it. A project can be deleted only if it was not sold and never had an expense, voucher or sale money; this removes its photos, documents and sale page. Files used by a financial record cannot be removed. An owner is kept, and deleting an owner only unlinks the project.

**Rules in the database.** Sold needs a price and a date; sale steps cannot come before the booking; agreements cannot end before they are signed; vouchers stay within their expense; cancelled records cannot be changed. `check_sale_money`, `guard_project`, `guard_expense` and `guard_entry` hold the rules for sale money, closing and cancelling.

**Functions.** `backup_data` (every record of the signed-in owner, for the full backup), `is_record_file` (is this file part of a financial record), `enforce_single_owner` and `is_registration_open` (one account), `open_listing` and `is_listed_file` (public sale page), `reminder_data` (missing records), `push_key`, `push_test`, `push_jobs`, `push_forget` (phone messages). A private schema holds the message keys.

**Files.** One private bucket, `files`. Links expire after a day.

**Job.** `nightly reminder` runs at 14:00 UTC, 10 pm in Malaysia.
