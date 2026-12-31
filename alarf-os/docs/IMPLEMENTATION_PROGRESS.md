# Implementation progress: Al-Arf OS 2.0

| Phase | Name | Status |
|---|---|---|
| 00 | System Audit | Complete, 30 December 2026 |
| 01 | Financial Calculation Engine | Complete and live, 30 December 2026. Migrations 15 and 16 are applied |
| 02 | Property 360 View | Live since 31 December 2026. Migration 17 is applied in production |
| 03 | Project Profitability | Not started |
| 04 | Cash Flow Forecasting | Complete and tested, not live yet (migration 19) |
| 05 | Deal Analyzer | Not started |
| 06 | Approval Centre | Not started |
| 07 | Director Command Centre | Not started |
| 08 | Project Lifecycle | Not started |
| 09 | Renovation and Vendors | Not started |
| 10 | Sales CRM | Not started |
| 11 | Capital and Investors | Not started |
| 12 | Business Intelligence | Not started |
| 13 | Staff and Management | Not started |
| 14 | AI Business Analyst | Not started |
| + | Company calendar, papers and director account (outside the plan, see `COMPANY_COMPLIANCE.md`) | Live since 31 December 2026, migration 18 applied |
| FINAL | System Review | Not started |

## Phase 00
- Audited the code, database structure, permissions, calculations, tests and speed at 123 projects.
- Wrote the five documents in this folder and `CLAUDE.md`.
- Changed no feature and no database structure.

## Phase 01
- Full backup, restore script and a rehearsed recovery (`BACKUP_AND_RECOVERY.md`).
- One engine for returns, stages of profit, capital and cash (`calc.ts`, `returns.ts`).
- Sale money, closing, refunds, cancelling, archiving, and checks for duplicates.
- Report: `PHASE_01_REPORT.md`.

## Phase 02
- One page for each house: overview, warnings, things to do, quick actions and 11 tabs.
- Tasks with a person and due date, a responsible person, a timeline and an automatic history.
- Report: `PHASE_02_REPORT.md`.

## Phase 04
- Cash now, a forecast by day, week and month, planned payments, a what-if, and warnings.
- Report: `PHASE_04_REPORT.md`.

## Decisions waiting for the owner
1. Automatic backups: a paid database plan, or another arrangement.
2. Whether other people will sign in, and when.
3. Whether outside investors are used.
4. Which date counts as income for tax: booking, SPA or money received. The accountant should confirm.
