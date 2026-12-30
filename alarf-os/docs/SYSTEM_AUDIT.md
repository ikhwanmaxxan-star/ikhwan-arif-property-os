# System audit (Phase 00)

> Findings are as of Phase 00. Notes marked **Phase 01** are done and live.

Done on 30 December 2026 from the code, the live database structure and a local load test. No feature and no database structure was changed. The repository is public, so company figures are left out.

## 1. Technology
| Part | What is used |
|---|---|
| App | Next.js 16.5 App Router, React 19, TypeScript, Tailwind CSS 4, about 3,900 lines |
| Data | Supabase (Postgres, Auth, private file storage), free plan, Singapore |
| Hosting | Vercel, Singapore; a push to `main` deploys |
| Jobs | One database job (`pg_cron`) sends the nightly reminder |
| Made on the device | Posters, videos, ZIP files |
| Made on the server | Payment vouchers and payslips (PDF), the Excel export |

Pages read through `src/lib/data.ts` on the server. Forms write straight to Supabase from the browser, and row level security with table checks and triggers guard them. There is no separate API layer. This is simple and sound for one user. Approvals and roles will need rules in the database, because the browser is not a trusted place for them.

## 2. Modules
Dashboard, Projects (summary, expenses, vouchers, photos, videos, documents, sale page), Deal calculator, Owners, Staff (payslips), Finance (cash book, tax deductions, financing), Posters (images, video), Reminders, Settings, public sale page, login.

## 3. Sign-in and permissions
- The first account owns the system; a trigger refuses every later sign-up.
- Row level security is on for all 13 public tables. Every policy is "my own rows" (`user_id = auth.uid()`).
- Visitors can read only an open sale page and the files chosen for it.
- There are no roles, no staff logins and no history of who changed what.
- **Consequence:** a second user would see an empty system. Company-wide ownership of rows must come before roles, approvals or staff home pages.

## 4. Financial calculations
Centralised in `src/lib/calc.ts` and shared by the dashboard, projects, calculator, Finance, target and Excel. Amounts are `numeric(14,2)` in the database and rounded to the sen in code. A missing price gives no profit, not zero. Estimates never mix with earned profit. Formulas: `BUSINESS_RULES.md`.

## 5. Findings
| # | Level | Finding | Phase |
|---|---|---|---|
| 1 | High | ROI divides by money paid out, without the owner's net price. OS 2.0 asks for profit over total project cost, which gives a much lower figure. One definition must be chosen. **Phase 01:** both are shown, each with its formula. | 01 |
| 2 | High | No company cash balance. The cash book leaves out project spending and has no opening balance, so it cannot answer "how much money do we have?" | 04 |
| 3 | High | No history. Changing a price, budget or expense replaces the old figure, so the original plan and the reason profit fell are lost. **Phase 02**, on the working branch: each change to a project and its records is kept with the old and new value. | 03, 06 |
| 4 | High | The free database plan has no automatic daily backups. The Excel and ZIP downloads are made by hand. **Phase 01:** a full backup and a tested restore exist, still started by hand. | Before 01 |
| 5 | High | Deleting a project also deletes its expenses and issued vouchers, though vouchers exist for audit. **Phase 01:** financial records can no longer be deleted; projects are archived. | 01 or 03 |
| 6 | Medium | Rows belong to a user, not to the company (section 3). | 06 |
| 7 | Medium | The same cost can be recorded in a project and in Finance, for example loan interest, tax or advertising. Nothing warns about it. **Phase 01:** the app now warns before saving and lists older pairs. | 01 |
| 8 | Medium | The dashboard warns 60 days before an agreement ends, but the nightly phone message does not mention it. | 08 |
| 9 | Medium | The Reminders page has no paging. With 7,200 missing receipts it was 10 MB. | 02 |
| 10 | Medium | Project photos and videos share the free plan's small file storage. One hundred projects will not fit. | Before growth |
| 11 | Low | Dashboard and Projects send every project at once: about 0.5 MB for 123 projects. | 07 |
| 12 | Low | Six foreign keys have no index. No effect at today's size. | 06 |
| 13 | Low | Applied migrations have no written undo steps. | From 01 |
| 14 | Low | `npm audit` reports one moderate advisory in the production packages. | 01 |

## 6. Speed at size
Local production build, 123 projects and 8,400 expenses, third request:

| Page | Time | Size |
|---|---|---|
| Dashboard | 0.38 s | 545 KB |
| Projects | 0.43 s | 503 KB |
| Finance | 0.34 s | 40 KB |
| Reminders | 1.13 s | 10,302 KB |
| Owners | 0.37 s | 26 KB |
| Excel export | 0.64 s | 197 KB |

One hundred projects are workable in the present design. Reminders and file storage are the limits to fix first. Finance had few entries in this test, so it was not measured at size.

## 7. Interface
One visual language, phone and desktop layouts, keyboard focus, reduced motion and reduced transparency are handled. The browser test checks that no screen is wider than a phone. The phone bar already holds seven items, so new modules need grouping instead of more tabs.

## 8. Tests
30 unit tests and 38 browser checks cover the main flows, and the screens are also measured in WebKit. Not covered at the time: automatic runs on each push, restoring from a backup (covered since Phase 01), several users at once, and speed on real phones.

## 9. View by role
| Role | Today |
|---|---|
| Managing Director | Good on profit, target, waiting time and budgets. Missing: cash, commitments, decisions waiting. |
| Finance | Good on vouchers, payslips, receipts and tax grouping. Missing: cash balance, unpaid bills, forecasts, history. |
| Acquisition | Has the calculator. Missing: a list of deals being worked on and why deals were lost. |
| Project management | Has budget and status. Missing: tasks, target dates, contractor records, defects. |
| Sales | Has sale pages, posters, videos and sale steps. Missing: enquiries, viewings, offers, follow-ups. |
| Administration | Has documents and reminders. Missing: checklists of required documents. |

## 10. Recommended architecture
Keep the present stack and extend it.
1. Add a company and its members, and move row ownership from the user to the company, before any second login.
2. Keep one calculation library. Add dated cash events that link to the expense, sale or loan that settles them, so planned and actual money cannot both count.
3. Record changes to money, prices and status in a history table filled by triggers.
4. Put approvals and other sensitive steps in database functions, not in the browser.
