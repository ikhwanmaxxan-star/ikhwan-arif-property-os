# Al-Arf OS: design and plan

**Why:** Al-Arf Sdn. Bhd. flips houses. The owner wants the true cost, profit and ROI of every house in one place, and ready-made
before/after posters for social media. One person uses it; nobody else signs in.

## What it does
- **Dashboard:** capital in unsold projects, profit earned, ROI, average days to sell, profit per project.
- **Projects** (Projek 1, 2, …): status Deal → Reno → Untuk Dijual → Terjual; filter Belum terjual / Terjual.
  Tabs: Ringkasan, Belanja (date, category, amount, payee, receipt), Sebelum & Selepas (slider), Video (upload or link).
- **Owners:** name, phone, email, notes, and the houses dealt with each.
- **Poster:** three designs × three sizes (4:5, 1:1, 9:16), made in the browser as PNG, with a caption to copy.
- **Settings:** company name, phone, handle and logo used on posters.

## Rules
- Capital = deal price + all expenses. Profit = sale price − capital. ROI = profit ÷ capital.
- An unsold project uses its target price and is labelled Anggaran; it never enters earned profit or ROI.
- Overall ROI = total profit ÷ total capital of sold projects.
- Days to sell count from the advertising date, or from the deal date when chosen or when there is no advertising date.
- A poster says TERJUAL only when the project is sold. It never shows cost or profit; the sale price is off unless switched on.
- Sold needs a sale price and a sold date. The first account owns the system and sign-up then closes.

## Approaches considered
1. *A module in HartaOS:* least work, but mixes company accounts with agency work. The owner asked for another OS.
2. **Chosen: a separate app** in `alarf-os/`, with its own database and login, on the same stack as HartaOS.
3. *A spreadsheet:* no before/after, video or posters.

Not included: staff accounts, loan-based ROI, tax, automatic posting to social media.

## Plan
1. `supabase/migrations`: tables, checks, row level security, private file bucket, `project_summary` view.
2. `src/lib/calc.ts` with unit tests: money, days, totals, video links, captions.
3. Shell, login, dashboard, projects, expenses, photos, video, owners, settings.
4. `src/lib/poster.ts`: canvas designs; `/poster` page.
5. Browser test of the whole flow on a local database; screenshots on phone and desktop.

Review focus: over 1,000 expenses must still total correctly (sum in the database); a loss shows as a loss; same-day sale;
project with no photos; long project names on posters.
