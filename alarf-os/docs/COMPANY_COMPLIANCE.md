# Company: calendar, papers and director account

Not part of the original OS 2.0 phases. Approved by the owner on 31 December 2026.

## What it does
- **Calendar** (`/syarikat`): legal dates worked out from the registration date and financial year, plus dates the owner adds. Each can be marked as done with proof, moved, or marked as not needed with a reason.
- **Papers** (`?lihat=fail`): company documents with an end date. A renewed paper keeps its older version.
- **Director account** (`?lihat=pengarah`): who owes whom between the company and its director, read from Finance.
- The bell lists late dates, dates due within 30 days (10 for monthly ones) and papers that run out within 60 days. The phone message counts them 60, 30, 14, 7, 3, 2 and 1 days before, on the day, and every night once late. It carries no names.

## Rules, checked December 2026
The official pages could not be opened from the build environment, so these come from search extracts of them. The company secretary and accountant have the final word.

| Date | Rule used | Basis |
|---|---|---|
| Annual return | 30 days after the registration anniversary, not in the first calendar year | Companies Act 2016 s.68, SSM PD 5/2018 |
| Statements to shareholders | 6 months after the year end | s.258, SSM FAQ Part L/M |
| Statements to SSM | 30 days after they were sent to shareholders | s.259 |
| Form C | 7 months after the year end | LHDN 2026 filing programme |
| CP204 | 30 days before the financial year starts | LHDN tax estimate page |
| CP204 instalments | the 15th, only when switched on | LHDN Public Ruling 4/2025 examples |
| Form E | 31 March. An e-Filing grace period (30 April in 2026) is not assumed | LHDN 2026 filing programme |
| Form EA | end of February, only for years with payslips | LHDN Form E notes |
| EPF, SOCSO, EIS, PCB | the 15th of the next month, for months with a payslip or active staff | payroll guides, not confirmed at the source |

Not covered: the first financial period when it is longer or shorter than a year, SST, e-Invoice, CP204A changes, CP58 and stamp duty.

## Choices
- Dates before the calendar was set up are shown under "Check with your secretary", one year back, and never as late. The app cannot know what was filed.
- `filings` holds only what was acted on. Dates themselves are always worked out (`src/lib/compliance.ts`), so correcting the registration date corrects them all.
- A cost the director paid personally is saved in Finance with the account `Director`. It counts for tax, is left out of company cash, and is owed back to the director. It is for company costs only, not project expenses.
- Salary, fees and dividends are outside the director account.

## Database
- Migration `20261231000018_company.sql`: three columns in `settings`, the tables `filings` and `company_files`, and one more value for `entries.account`. No existing row changes.
- Undo: `supabase/rollback/20261231000018_company.sql`, then deploy the earlier app. Records go to the schema `company_kept`.
- Tests: `tests/company.test.mjs`, `tests/company.e2e.mjs`, `tests/restore.mjs`, `tests/rollback.mjs`.
