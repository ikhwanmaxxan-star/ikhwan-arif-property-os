# Wealth Lens

Investment performance and wealth planning tool for client meetings. Bahasa Malaysia and English, light and dark, installable on iPhone and iPad, works offline after the first visit.

It is a consultant's own presentation aid, not an official application of Public Mutual or any other company.

## Run

```bash
npm install
npm run dev            # http://localhost:3000
npm run build && npm start
```

No API keys or environment variables are needed.

**Vercel:** import this repository as a new project and set **Root Directory** to `wealth-lens`.

## Check

```bash
npm run typecheck && npm run lint && npm run test:unit
npm run build && npx next start -p 3100   # in one terminal
npm run test:e2e                          # in another; needs Playwright with Chromium
```

## Demo data and verified data

- **Demo Mode** uses three invented funds (Fund Alpha, Beta and Gamma). Every screen, PNG and PDF is marked as demo.
- **Verified Data Mode** shows only funds whose prices you imported with a named source, that pass the checks, and that you confirmed.

The library starts with four real funds but holds **no prices or returns** for them, so none appears in Verified Data Mode yet.

- Public Islamic Equity Fund (PIEF) and Public Equity Fund (PEF): code, objective, fees and benchmark were read from their official Product Highlights Sheets, dated 28 August 2026 and 30 January 2026.
- Kenanga Syariah Growth Fund and Kenanga Growth Fund: name, launch date and objective come from search results only, because the Kenanga site refuses automated access. Check them against the fact sheet.

Do not type published "average annual returns" into anything here. Public Mutual's sheets divide total return by the number of years, which is not CAGR.

To add a real fund:

1. **Data Management**: pick the fund, or add one, and complete its profile from the fact sheet.
2. Import NAV history (CSV or Excel), then distributions and unit splits. Templates are on the page. Every import needs a source.
3. Resolve anything under "Needs checking". A sudden drop is usually a missing distribution or unit split.
4. Choose **Verify this data**, then switch to Verified Data Mode. Any later change to that fund clears the mark.

Data stays in the browser on that device. Use **Backup** to keep a copy or move it to another device. The client's name and session inputs are kept in memory only and disappear on reset or reload.

## How figures are calculated

- Returns reinvest distributions and adjust for unit splits. The management fee is already inside NAV and is never deducted again.
- Each payment buys at the first NAV on or after its date. No average return is ever used for history.
- The sales charge is a percentage of NAV (`amount / (1 + rate)`) or of the amount paid; choose in the simulator.
- XIRR uses actual dates over 365 days. Periods shorter than a year are not annualised.
- Missing history shows `N/A`. A gap of more than 10 days disables the simulation and says why.
- Goal projections use a constant effective yearly rate, with payments at the start of each month. "Cost of waiting" delays the monthly payments; current savings stay invested throughout.

## Before using it with clients

Nobody has approved this app. Have your compliance team review it, then record the approval in Settings.

It was built against the Securities Commission's [advertising guidelines](https://www.sc.com.my/regulation/guidelines/advertising-and-promotion) (in effect from 1 November 2025) and FIMM's guidance notes of 26 September 2025. What each point led to:

| Rule | In the app |
|---|---|
| 8.16 state that the SC has not reviewed it | In every footer, PNG and PDF |
| 8.09 returns net of charges | Simulator, comparison table and PDF deduct the sales charge |
| 8.03 point to the disclosure document and its date | Fund profile and PDF, when recorded |
| H1, H2 past performance, no odd periods | Risk note throughout; note when dates are hand-picked |
| I1 comparisons | Same period for every fund; differences listed |
| J2 show a fall as well as growth | Goal planner always includes a weak-market case |
| L1 explain technical terms | "What these terms mean" |

Points for your compliance team to decide:

- The historical chart and fund profile show returns *before* sales charge, and say so.
- "The cost of waiting" may be read as urgency, which FIMM advises against. It carries a note that it is not a reason to rush.
- Whether a client presentation needs to be identified as an advertisement (5.05).

## Structure

- `src/lib/finance.ts`: calculations. `src/lib/import.ts`: import and data checks. `src/lib/pdf.ts`: report.
- `src/components/`: one file per page.
- `supabase/migrations/`: PostgreSQL schema for a future shared database. The app does not use it yet.
