# HartaOS

Manage Smarter. Close Better. Grow Faster.

A private workspace for one real estate negotiator: property listings, CRM, follow-ups, calendar and reports.
Next.js 16, TypeScript, Tailwind CSS 4, shadcn/ui, Supabase (Postgres, Auth, Storage).

## Go live

### 1. Database (Supabase)

1. Create a project at supabase.com. The Singapore region is closest to Malaysia.
   `vercel.json` runs the app in Singapore too, so each page does not cross the world to reach the database. Change both together.
2. Open **SQL Editor** and run every file in `supabase/migrations` **in order**, from `…01_schema` to `…24_near`.
   With the CLI instead: `npx supabase link` then `npx supabase db push`.
3. From the project's API settings, copy the **Project URL** and the **publishable** key. The secret (service role) key is never used by this app.

### 2. App (Vercel)

1. Push this folder to a **private** GitHub repository and import it in Vercel.
2. Deploy. The live project's public address and publishable key are already in `.env.production`, and Vercel supplies the
   app's own address, so there is nothing to fill in.

To use another Supabase project, edit `.env.production` or set the names in `.env.example` in Vercel, then redeploy. On a host
other than Vercel, also set `NEXT_PUBLIC_SITE_URL` to the app's address.

### 3. Connect the two

In Supabase, under **Authentication → URL Configuration**:

- **Site URL**: your app's address
- **Redirect URLs**: `https://your-app.vercel.app/auth/callback**`

Without this, confirmation and password-reset emails open the wrong page.

### 4. Create your account straight away

Open the app and register. **The first account becomes the owner, and after that the database accepts only people the owner invites from the Team page**, so do this
as soon as the app is live. Then fill in **Settings** (agency, REN number, phone, loan rate).

Before relying on it daily, set up your own SMTP sender in Supabase (its built-in email is meant for testing) and check that your
Supabase plan includes the backups you want.

## Run locally

Needs Node 20.9+ and Docker.

```bash
npm install
npx supabase start
cp .env.example .env.local   # fill in the URL and publishable key printed by the previous command
npm run dev
```

## Tests

Both use the local stack only. The end-to-end test needs an empty database (`npx supabase db reset`) and Playwright (`npm i -D playwright && npx playwright install chromium`).

```bash
npm run test:unit       # search words and pasted listings are read correctly
npm run test:speed      # searches over 100,000 synthetic listings; rolls back, takes about a minute
npm run test:security   # one account cannot read, change or link another's data; rolls back
npm run test:e2e        # every module in a real browser, plus phone and tablet layouts
```

## How it is organised

```
supabase/migrations/     tables, security rules, triggers, reporting functions
src/proxy.ts             refreshes the session, sends signed-out visitors to login
src/app/(auth)/          login, forgot password
src/app/(app)/           one folder per module
src/components/          ui/ is shadcn; the rest is grouped by module
src/lib/actions/         every write: validate, then save as the signed-in user
src/lib/queries.ts       list filters, sorting, photo links
src/lib/constants.ts     option lists (mirror the CHECK constraints in the schema)
src/lib/validation.ts    form rules
```

Behaviour worth knowing

- **Expired** and **Overdue** are calculated from dates in Malaysian time, never stored, so nothing needs a nightly job.
- **Active listings** means listing status Active, not expired, sold, rented or withdrawn.
- **Needs follow-up** means status "Follow-Up Required", or a follow-up due today or earlier, for leads that are not converted or lost.
- The same phone number can be saved once per category, whatever format it is typed in.
- **To verify** means a co-agent listing never confirmed, or last confirmed more than 14 days ago.
- Suspected duplicates are only paired for review. A stated fact that differs (rooms, floor, size, position) rules a pair out.
- Agents are recognised by phone number; a listing without one is not in the agent list.
- **Ready to advertise** needs a unit confirmed within 14 days, advertising and photo permission, a price and a place. Own listings need only be available and not expired.
- Ad text comes from templates (Advertising → Templates). Another agent's wording and contact are never used, and nothing is ever posted by the app.
- Record IDs never repeat, but a number can be skipped if a save is rejected.
- Photos are resized in the browser, which also strips GPS data, and are only reachable through links that expire after an hour.

## Buyer matching

`src/lib/buyer.ts` reads a WTB message with fixed rules (no AI) and scores listings. `match_buyer()` in the database does the filtering:

- A listing that breaks a mandatory requirement is never shown as a match. If it breaks exactly one, by a little, it is an Alternative Option that names what differs.
- A mandatory fact the listing does not state puts it under Needs Verification.
- Weights: location 30, budget 25, type 15, rooms 10, tenure and lot 10, size 5, extras 5, scaled to what was asked. Budget flexibility is off unless the user picks it.
- A test added to `buyer_test()` in the database must be added to `testReq()` in `buyer.ts` too.

## Demo Mode

Settings > Demo Mode fills the account with fictional listings and buyers (`src/lib/demo.ts`). Each row has a `demo` flag and row level security shows only
demo rows while the mode is on and only real rows while it is off, so the two are never mixed. File import works in Live Mode only.

## Deal Matcher

`wanted_posts` holds WTB posts by other agents, apart from the owner's own `leads`. `deal_queue()` hands out requirements that have not seen the newest
listings, `src/lib/actions/deals.ts` scores them with the same rules as Buyer Matching, and `save_deals()` stores them. It runs after an import and when
the dashboard or Deal Matcher opens. Co-agency is always shown as something to confirm.

## BMV Radar

`market_records` holds completed sales (NAPIC's published Open Sales Data, copied by `src/lib/napic.ts` into rows marked `shared` that every member reads, plus files the owner imports) and portal asking prices (typed in, or from a file the owner may use).
Nothing is collected from a portal automatically. `comparables()` picks similar records of one source: same project within 25% of the size, or, when there are
fewer than three, same area within 20%. Sales go back three years, asking prices one. `value_listings()` stores the median, adjusted for size, in `valuations`,
separately for each source, and rows are dropped when the listing or the market data changes. Fewer than three records give no estimate.
The file reader is `src/lib/market.ts`; flipping costs and tax rates are in `src/lib/flip.ts` and need checking when a Budget changes them.

The estimate from completed sales is also a search filter ("bmv 20%"), a buyer requirement (`bmv` in `buyer.ts` and `buyer_test()`) and a dashboard count.
`src/lib/buyers-for.ts` finds the owner's own buyers for one listing with the same scoring as Buyer Matching.

## Property grades

Telegram Search grades every advertisement for sale A, B, C or Ungraded. `src/lib/grading.ts` holds all the rules and the sums, with tests in `tests/grading.test.mjs`;
A home without enough completed sales stays Ungraded. When at least 3 other homes in the same development are advertised and it is cheaper than their median by the Grade B limit, its card says "Murah dari iklan lain". That compares asking prices only and is not a grade.
the limits are in Settings (`users.grade_rules`). A grade needs two discounts: against completed sales of similar homes (`deal_market()`, 12 months, or 24 when there
are too few) and against the median of other advertisements in the last 90 days (Telegram, plus imported portal prices). Percentages are not rounded before grading.
Area-wide sales, too few records, auctions and teaser prices never give a grade. An asking price is never used as a sale.
`components/grades/use-grading.ts` does the work after the results are on the screen: compare, look for more advertisements of the same development (one request at a
time), save. It runs in the browser, because only the browser is signed in to Telegram, so grades refresh once a day when the page is opened, not while it is closed.
`deal_grades` keeps the link, facts, price and result, `deal_history` the prices, `deal_alerts` the notices. The Malay summary is built from fixed sentences, not AI.
PropertyGuru, iProperty, Mudah, EdgeProp and Brickz have no connection: their prices come in only from a file added under BMV Radar.

## Agent submissions

`/submit/<token>` is the only public page. `submit_listing()` checks the link and a limit of 200 a day; photos go to a folder that accepts at most ten files for
one hour. The owner accepts each one before it becomes a listing, with only the permissions the agent ticked.

## Telegram

**Export files.** Telegram Sources reads the JSON that Telegram Desktop exports (`src/lib/telegram-export.ts`), in the browser. Personal chats, bots and
saved messages are never listed, forwarded posts are left out unless ticked, and the owner confirms that the channels' admins agreed. `src/lib/classify.ts`
sorts messages with fixed rules. The same advertisement in several channels is one listing with several `listing_sources`.

**Telegram Search (`/telegram`).** The owner signs in with their own Telegram account and searches the channels and groups they joined. It is a small Telegram
client that runs in the browser (`src/lib/telegram-client.ts`, mtcute): the API ID and the login session stay in that browser and never reach the server or the
database. It only asks Telegram when the owner presses Search, one request at a time, and never requests private chats. `src/lib/telegram-live.ts` reads the
answers with fixed rules; results link to the original post and the messages are not saved. Do not add background reading, bulk copying, storage or AI here: Telegram's
terms allow a client, not a collection. The one thing kept is the grade of an advertisement for sale (see Property grades), never its wording, photos or phone number. Sponsored messages show in the official app, where every post is opened. `public/mtcute.wasm` must match the installed
`@mtcute/wasm` (a unit test checks it).

**Bot.** Telegram Sources also connects the owner's own bot. Listings arrive when the owner forwards them, or from a channel whose admin
added the bot and whose permission was recorded. The bot never reads channel history or saves
protected or re-shared posts, and message text is read by fixed rules only. Telegram's terms (content licensing, API and bot
developer terms, read December 2026) forbid scraping channels and any AI use of the data without each user's consent; keep it out
of any AI module added later. The bot token is used once and never stored. The end-to-end test needs the app started with
the addresses listed at the top of `tests/e2e.mjs`.

## Owner Assistant

Answers owners who tap a Click-to-WhatsApp ad, qualifies them into Leads and hands them over. Off until switched on.

**Ad page.** `/w/<token>` is the address for a Facebook ad that leads to a website. It records a name and number as a Raw lead, then opens WhatsApp. It needs none of the settings below.

**Settings (Vercel, never the repository or `.env.production`):** `ANTHROPIC_API_KEY`, `WHATSAPP_API_URL`, `WHATSAPP_API_KEY`, optional `WHATSAPP_KEY_HEADER`,
`WHATSAPP_VERIFY_TOKEN` and `WHATSAPP_APP_SECRET`, and `TELEGRAM_BOT_TOKEN` for alerts. See `.env.example`. The app shows a checklist under Owner Assistant, Settings.

**WhatsApp.** A number that must keep working in the WhatsApp Business app can only be connected by a Meta partner that offers "coexistence". Registering it directly on
the Cloud API takes it off the phone. The partner needs the fields `messages` and `smb_message_echoes` sent to the address created in Settings. The payload field names
come from published descriptions and must be checked against the partner's first real messages.

**360dialog.** With `WHATSAPP_API_URL=https://waba-v2.360dialog.io/messages` and `WHATSAPP_KEY_HEADER=D360-API-KEY`, Settings shows **Connect WhatsApp**, which registers
the address for the number (`POST /v1/configs/webhook`). A new API key at 360dialog removes the address there, so connect again after changing the key.

**How it decides.** `src/app/api/whatsapp/[secret]` passes each event to `assistant_receive`, which drops everything that is not a chat from an ad marked "Owner ad".
After six quiet seconds `src/lib/assistant/run.ts` asks Claude for one structured answer. `rules.ts` scores the owner, checks the reply (no value, promise, confirmed
time or second question) and decides when a person is needed; `assistant_save_turn` has the last word on whether it may still be sent. A send with an uncertain result is never repeated.

**Live** needs all sixteen test conversations in `scenarios.ts` to pass on the current instructions. Changing `prompt.ts`, the model or the service text returns it to Draft.

## Backup

In **Settings > Backup**, each member can download a records-only JSON or a ZIP with the same records, listing photos, thumbnails and remaining submission files. Keep the export private. See [Recovery](docs/recovery.md) for file verification, exclusions, staging checks and the separate Storage restore. A new table must be listed in `src/lib/backup.ts` or the app does not compile.

## Adding modules later

Create a migration with `user_id`, the "owner only" policy and composite foreign keys, as the existing tables do. Entry points:

- **Industrial property**: add `Industrial` to the `property_type` check and to `PROPERTY_TYPES`; put specialised fields in a 1:1 table.
- **Commission, documents**: new tables referencing `properties (id, user_id)` and `leads (id, user_id)`.
- **AI matching and scoring**: buyer and tenant requirements are already typed columns comparable with `properties`.
- **Shared listings for the team**: members have separate records today; sharing needs wider policies.
