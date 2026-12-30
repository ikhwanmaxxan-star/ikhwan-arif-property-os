# Implementation progress: Al-Arf OS 2.0

| Phase | Name | Status |
|---|---|---|
| 00 | System Audit | Complete, 30 December 2026 |
| 01 | Financial Calculation Engine | Complete on the working branch, 30 December 2026. **Not live**: migrations 15 and 16 are not applied to production |
| 02 | Property 360 View | Not started |
| 03 | Project Profitability | Not started |
| 04 | Cash Flow Forecasting | Not started |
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

## Decisions waiting for the owner
1. When to put Phase 01 live. Make a full copy of the records first.
2. Automatic backups: a paid database plan, or another arrangement.
3. Whether other people will sign in, and when.
4. Whether outside investors are used.
5. Which date counts as income for tax: booking, SPA or money received. The accountant should confirm.
