# Phase 02 report: Property 360 View

## What was built
- **Overview:** profit, capital, price and ROI; warnings; things still to do; progress; property details; money and time.
- **Quick actions:** add expense, add task, update status, upload document, financial breakdown.
- **Tabs:** Overview, Acquisition, Financials, Legal, Timeline, Renovation, Sales, Payments, Documents, Tasks, Activity.
- **Tasks:** given to staff or the owner, with a due date. Due tasks are in the reminders and the nightly message.
- **History:** triggers record each change with its old and new value.
- Tasks and history are in the full backup, the restore and the Excel file.

## Choices
- **No Investors or Approvals tab.** They belong to Phases 11 and 06, and the plan asks for no unfinished pages. A new tab is one line in `TABS` in `projek/[id]/page.tsx`.
- **Existing addresses still work**, such as `?tab=belanja`. Expenses are now under Financials, photos and videos under Renovation, and sale money under Sales.
- **No new formula for profit.** Every figure comes from `calc.ts` and `returns.ts`.

## Database
- Migration: `20261231000017_property_360.sql`. It adds `projects.responsible_id`, `tasks`, `activity` and triggers, and changes no existing row.
- Undo: `supabase/rollback/20261231000017_property_360.sql`, then deploy the earlier app. Tasks and history are kept in the schema `phase02_kept`.
- **Apply the migration before the new app.** The new app reads the new tables; the earlier app works with or without them.

## Known limits
- History starts when the migration is applied. The Timeline covers earlier dates.
- The history does not say who made a change, because only one person can sign in.
- A page shows the newest 200 changes. The Excel file has them all.
- "Responsible person" and "given to" are labels. Staff cannot sign in or get a message.

## Tests
56 unit tests, and 52 browser and database checks (39 general, 7 for Phase 01, 6 for this phase). Every tab was also opened in WebKit, the engine of Safari, at phone width. See `tests/property.test.mjs` and `tests/property.e2e.mjs`. The restore and rollback rehearsals include the new tables.
