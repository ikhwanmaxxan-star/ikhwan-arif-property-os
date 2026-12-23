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

The library starts with the *names* of four real funds. It holds no prices, returns, fees or launch dates for them, because the official sites could not be read when the app was built. Check each name, share class and code against the official fact sheet.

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

The disclosures were written from general knowledge of Malaysian requirements. The Securities Commission's advertising guidelines and FIMM's guidance were **not** read in full, and nobody has approved this app. Have your compliance team review it, then record the approval in Settings.

## Structure

- `src/lib/finance.ts`: calculations. `src/lib/import.ts`: import and data checks. `src/lib/pdf.ts`: report.
- `src/components/`: one file per page.
- `supabase/migrations/`: PostgreSQL schema for a future shared database. The app does not use it yet.
