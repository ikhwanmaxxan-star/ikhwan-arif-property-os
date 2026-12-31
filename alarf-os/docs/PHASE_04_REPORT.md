# Phase 04: Cash flow

Finance > Cash flow. It answers one question first: can the company take on another house now?

## What it does
| Part | What is there |
|---|---|
| **Forecast** | Cash now, what belongs to owners, money in and out over 90 days, the reserve, how long cash lasts, the room for another house, warnings, a 12-month chart, and the detail by 13 weeks, 12 months or 31 days |
| **Planned** | Payments the owner knows are coming, once or monthly. They also appear in the reminders from three days before |
| **What if** | New houses, later sales, later loan payouts, lower prices, dearer renovation, new financing, money taken out, higher running costs. Now and what-if side by side |
| **How accurate it was** | Each balance beside the records and the earlier forecast |

The rules are in `BUSINESS_RULES.md`. The calculations are in `src/lib/cash.ts` and nowhere else.

## Database: migration 19
Adds `cash_checks`, `cash_plans` and `settings.cash`. It changes no existing row. The full backup, the restore script and the Excel file include them.

To undo: make a full backup, return the app to the version before, then run `supabase/rollback/20261231000019_cash_flow.sql`. Balances and plans are kept in the schema `cash_kept`.

## Tests
- `tests/cash.test.mjs`: the sums, no double counting, late money, periods that agree with the daily balance, and the what-if leaving the original untouched.
- `tests/cash.e2e.mjs`: the database rules and every screen, on a computer and at 360 px.

## Limits
- It is only as good as the balance and the dates. The dates buyers pay matter most.
- One balance for the whole company. Separate bank accounts are not kept apart.
- EPF, SOCSO, EIS and PCB are assumed paid on the 15th of the next month.
- Projected company tax is not included.
- Cash warnings are on the page, not in the nightly phone message. Planned payments are.
