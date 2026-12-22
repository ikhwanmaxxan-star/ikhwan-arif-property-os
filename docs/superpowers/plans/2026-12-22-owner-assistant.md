# AI Owner Assistant Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Answer owner enquiries from chosen Click-to-WhatsApp ads, qualify them into the existing CRM, and hand them to Ikhwan, with Practice and Draft before Live.

**Architecture:** A webhook drops everything that is not an owner-ad chat, stores the rest through secret-checked database functions, answers 200, then prepares a reply in `after()`.
One structured Claude call returns the reply and the facts; pure functions score, check and decide; the database makes the final "may this be sent" decision atomically.

**Tech Stack:** Next.js 16.5.3, Supabase Postgres, Zod 4, `@anthropic-ai/sdk` ^1.24.0, node:test, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-22-owner-assistant-design.md`

## Global Constraints

- Read the matching guide in `node_modules/next/dist/docs/` before writing Next.js code (AGENTS.md).
- No Supabase secret key. Signed-out entry is only through `security definer` functions with `set search_path = ''`, granted to `anon`, that check a secret hash.
- Every new table: `user_id`, row level security "owner only", composite foreign keys `(id, user_id)`, as in `20261222000001_schema.sql`. Webhook writes to `leads`, tasks and events set `demo = false` explicitly.
- Never log message text, names, phone numbers, tokens or raw webhook bodies.
- Model `claude-opus-5-6`, `output_config.effort: "low"`, no `thinking` field, `fallbacks: "default"` with beta `server-side-fallback-2026-07-01`. Discard any reply whose `stop_reason` is not `end_turn`.
- Limits from the spec: 600 characters, one question, 6-second wait, 24-hour window, 30-day silence.
- `src/lib/assistant/*` files marked pure import nothing from Next.js or Supabase, and use `.ts` import paths so node:test can load them.
- Plain-language UI text in the app's existing English style. Migrations are not applied to the live project without Ikhwan's yes.

## Review Focus

1. The same webhook delivered twice, or out of order: one stored message, one reply. (Task 3)
2. The client sends another bubble, or Ikhwan replies from his phone, while the AI is writing: the old reply is never sent. (Tasks 3, 5)
3. WhatsApp accepts a message but the response times out: marked "Unknown", never sent again automatically. (Task 5)
4. "Tak berminat nak jual murah" is not an opt-out; "stop" alone is. (Task 1)
5. No phone number in the message (username account): the chat works and no lead is created until a number is given. (Tasks 2, 3)

## Files

- `src/lib/assistant/rules.ts` (pure): facts, score, opt-out, reply checks, next step
- `src/lib/assistant/webhook.ts` (pure): reads Cloud API payloads
- `src/lib/assistant/prompt.ts` (pure): instructions, version hash, message building
- `src/lib/assistant/ai.ts`, `whatsapp.ts`, `notify.ts`, `run.ts` (server-only): the AI call, sending, Telegram alert, the whole turn
- `src/lib/assistant/scenarios.ts` (pure): the 16 test conversations and their checks
- `src/app/api/whatsapp/[secret]/route.ts`; `src/proxy.ts` (exclude `api/whatsapp/`)
- `supabase/migrations/20261222000014_assistant.sql`; `src/lib/database.types.ts`, `src/lib/types.ts`
- `src/lib/actions/assistant.ts`; `src/app/(app)/assistant/{page,[id]/page,practice/page,settings/page}.tsx`; `src/components/assistant/*.tsx`; `src/components/layout/nav.tsx`
- Tests: `tests/assistant-rules.test.mjs`, `tests/assistant-webhook.test.mjs`, `tests/assistant-run.test.mjs`, `tests/security.sql`, `tests/e2e.mjs`

---

### Task 1: Rules

**Files:** Create `src/lib/assistant/rules.ts`; Test `tests/assistant-rules.test.mjs`; Modify `package.json` (add the assistant tests to `test:unit`)

**Interfaces — Produces:**
```ts
export type Ownership = "owner" | "family" | "agent" | "buyer" | "tenant" | "unknown";
export type Facts = { ownership: Ownership; name: string | null; phone: string | null; location: string | null; property_type: string | null;
  expected_price: number | null; timeline: (typeof TIMELINES)[number] | null; motivation: string | null; wants_consultation: boolean | null; preferred_time: string | null };
export type Signals = { opt_out: boolean; wants_human: boolean; complaint: boolean; cannot_answer: boolean };
export const EMPTY_FACTS: Facts;
export function mergeFacts(old: Facts, next: Facts): Facts;            // null or "unknown" never erases a known value
export function scoreOf(f: Facts): "Hot" | "Warm" | "Cold" | null;
export function isOptOut(text: string): boolean;
export function replyProblems(reply: string, clientTexts: string[], first: boolean): string[];
export type Step = { stop: boolean; optOut: boolean; alerts: string[] };
export function nextStep(before: Facts, after: Facts, s: Signals): Step;
```

- [ ] **Step 1: Write failing tests** with these assertions:
```js
const owner = { ...EMPTY_FACTS, ownership: "owner" };
assert.equal(scoreOf({ ...owner, timeline: "1-3 Months", wants_consultation: true }), "Hot");
assert.equal(scoreOf({ ...owner, timeline: "Immediate", wants_consultation: null }), "Warm");
assert.equal(scoreOf({ ...owner, timeline: "3-6 Months", wants_consultation: true }), "Warm");
assert.equal(scoreOf({ ...owner, timeline: "Just Exploring", wants_consultation: true }), "Cold");
assert.equal(scoreOf({ ...owner, timeline: "Over 12 Months" }), "Cold");
assert.equal(scoreOf({ ...owner, ownership: "family" }), "Warm");
for (const o of ["unknown", "agent", "buyer", "tenant"]) assert.equal(scoreOf({ ...owner, ownership: o, timeline: "Immediate", wants_consultation: true }), null);
for (const t of ["STOP", "stop.", "Berhenti", "tak berminat", "Tidak berminat, terima kasih", "not interested", "jangan mesej saya lagi", "unsubscribe"]) assert.ok(isOptOut(t), t);
for (const t of ["tak berminat nak jual murah", "bus stop depan rumah", "saya nak berhenti kerja sebab tu jual"]) assert.ok(!isOptOut(t), t);
const p = (r, said = [], first = false) => replyProblems(r, said, first).length;
assert.equal(p("Baik, rumah tu di kawasan mana ya?"), 0);
assert.equal(p("Di mana? Jenis apa?"), 1);
assert.equal(p("x".repeat(601)), 1);
assert.equal(p("Rumah macam ni boleh dapat RM550k"), 1);
assert.equal(p("Noted, harga RM550,000 ya", ["nak jual 550k"]), 0);
assert.equal(p("Kami jamin rumah terjual"), 1);
assert.equal(p("We guarantee a quick sale"), 1);
assert.equal(p("Kami tak boleh jamin jualan"), 0);
assert.equal(p("Appointment confirmed esok 3pm"), 1);
assert.equal(p("Salam, nak jual rumah ke?", [], true), 1);
assert.equal(p("Salam, saya pembantu AI kepada Ikhwan Arif (REN 35921). Adakah anda pemilik rumah ini?", [], true), 0);
```
  Also: `mergeFacts` keeps a known price when the new one is null and replaces it when the client gives another; `nextStep` returns `stop: true` for human request, complaint, unanswered question, buyer, agent and tenant, `stop: false` with one alert on first becoming Hot and on a first or changed `preferred_time`, and no alert when nothing changed.
- [ ] **Step 2:** Run `node --test --experimental-strip-types tests/assistant-rules.test.mjs`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement. Compare money by value after reading `550k`, `RM550,000`, `0.55 juta`, `1.2m`; reuse the price reader in `listing-text.ts` if it exports one. Import `TIMELINES` from `../constants.ts`.
- [ ] **Step 4:** Run again. Expected: PASS.
- [ ] **Step 5:** Commit "Add the owner assistant's scoring, opt-out and reply rules".

### Task 2: Reading WhatsApp messages

**Files:** Create `src/lib/assistant/webhook.ts`; Test `tests/assistant-webhook.test.mjs`

**Interfaces — Produces:**
```ts
export type Inbound = { kind: "message"; number_id: string; message_id: string; contact: string; phone: string | null; name: string | null; at: string;
  text: string | null; media: string | null; ad: { id: string; headline: string | null; click_id: string | null } | null };
export type Echo = { kind: "echo"; number_id: string; message_id: string; contact: string; at: string; text: string | null };
export type Receipt = { kind: "receipt"; number_id: string; message_id: string; status: "sent" | "delivered" | "read" | "failed" };
export function readWebhook(body: unknown): (Inbound | Echo | Receipt)[];
export function validSignature(raw: string, header: string | null, appSecret: string): boolean;   // X-Hub-Signature-256, constant time
```
`contact` is `user_id` when present, otherwise the phone. `phone` is null when `from`/`wa_id` is missing.

- [ ] **Step 1: Write failing tests:** a text with `referral.source_type: "ad"` gives `ad.id`; `source_type: "post"` gives `ad: null`; a second message without referral gives `ad: null`; audio gives `text: null, media: "audio"`; a payload with `user_id` and no `from` gives `phone: null` and `contact` set; `field: "smb_message_echoes"` gives `kind: "echo"` with `contact` from `to`; statuses give receipts; one body with two entries gives both; group messages, `history` and `smb_app_state_sync` fields and malformed bodies give `[]`; `validSignature` accepts a computed HMAC and refuses a changed body, a missing header and a header of another length.
- [ ] **Step 2:** Run it. Expected: FAIL, module not found.
- [ ] **Step 3:** Check field names against Meta's webhook reference for `messages`, `smb_message_echoes` and business-scoped user IDs (`developers.facebook.com` must be allowed in the session's network settings; otherwise use the partner's docs). Implement.
- [ ] **Step 4:** Run. Expected: PASS.
- [ ] **Step 5:** Commit "Read WhatsApp messages, ad referrals and phone replies".

### Task 3: Database

**Files:** Create `supabase/migrations/20261222000014_assistant.sql`; Modify `src/lib/database.types.ts` (generated), `src/lib/types.ts`, `tests/security.sql`

**Interfaces — Produces tables:**
- `assistant_settings` (one per user): `mode` Off/Draft/Live default Off, `secret_hash`, `number_id`, `services` text, `prompt_version`, `tested_version`, `tested_at`
- `assistant_ads`: `ad_id`, `headline`, `use` New/Owner/Ignore default New, `chats` int; unique `(user_id, ad_id)`
- `assistant_blocked`: `contact`, `phone`; unique `(user_id, contact)`
- `assistant_chats`: `contact`, `phone`, `name`, `ad_id`, `click_id`, `handler` AI/Human/Opted Out, `handler_reason`, `facts` jsonb, `written` jsonb (values the assistant put on the lead), `score`, `lead_id`, `last_in_at`, `last_in_id`, `claimed_at`, `appointment` None/Proposed/Accepted; unique `(user_id, contact)`
- `assistant_messages`: `chat_id`, `wa_id`, `author` Client/AI/Ikhwan, `body`, `state` Received/Draft/Sending/Sent/Delivered/Read/Failed/Unknown/Rejected, `answers_id`, `at`; unique `(user_id, wa_id)`; unique `(chat_id, answers_id)` where author is AI and state is not Rejected

**Produces functions** (first argument always `p_secret text`; wrong secret raises 42501; granted to `anon`):
- `assistant_receive(p_secret, p_event jsonb) returns jsonb` → `{result: "ignored"|"new_ad"|"stored"|"human"|"opted_out"|"repeated", chat_id, message_id}`
- `assistant_claim(p_secret, p_chat uuid, p_message uuid) returns jsonb` → chat, messages, facts, mode, services; or null when a newer message exists, the handler is not AI, the mode is Off, or it is already claimed
- `assistant_save_turn(p_secret, p_chat uuid, p_message uuid, p_turn jsonb) returns jsonb` → `{send: boolean, message_id, lead_id}`; stores facts, score, reply, lead, task and activity, and re-checks every condition of `assistant_claim` under a row lock
- `assistant_mark(p_secret, p_message uuid, p_state text, p_wa_id text) returns void`

and, for the signed-in owner: `assistant_begin_send(p_message uuid, p_body text) returns jsonb` (Draft to Sending once, within 24 hours) and `assistant_forget(p_chat uuid) returns void` (Personal chat).

- [ ] **Step 1: Write failing checks** in `tests/security.sql`, inside its existing rolled-back transaction: wrong secret raises 42501; another account sees no row in all five tables; `anon` cannot read any table; a message without a referral leaves every table unchanged; an ad marked New returns `new_ad` and stores no text; a blocked contact on an owner ad is ignored; the same `message_id` twice returns `repeated` and one row; an older message does not replace `last_in_id`; a second claim of the same message returns null; `assistant_save_turn` returns `send: false` after a newer client message, an echo, Off mode, or an opt-out; an echo sets `handler = 'Human'`; an echo to an unknown contact stores nothing; Draft mode returns `send: false` with a Draft row; confirmed ownership creates one lead with `demo = false`, `source = 'Facebook Ads'`; an existing owner phone is linked and a price typed by the owner is unchanged; no phone means `lead_id` is null; after 30 days of silence the handler becomes Human unless the message has an owner ad; `assistant_begin_send` refuses a message after 24 hours and a second send.
- [ ] **Step 2:** `npx supabase db reset && npm run test:security`. Expected: FAIL, relation does not exist. (Start Docker first: `dockerd &`.)
- [ ] **Step 3:** Write the migration. Follow `telegram_receive` for the secret check and `set_config('request.jwt.claims', …)`. Changing `services` or `prompt_version` turns Live into Draft by trigger; a check refuses Live unless `tested_version = prompt_version` and an Owner ad exists.
- [ ] **Step 4:** Run the same command. Expected: PASS. Regenerate types: `npx supabase gen types typescript --local > src/lib/database.types.ts`, then `npm run typecheck`.
- [ ] **Step 5:** Commit "Store ad chats and decide in the database what may be sent".

### Task 4: The AI call and test conversations

**Files:** Create `src/lib/assistant/{prompt,ai,scenarios}.ts`; Modify `package.json` (`@anthropic-ai/sdk`), `.env.example` (`ANTHROPIC_API_KEY`); Test `tests/assistant-run.test.mjs`

**Interfaces — Produces:**
```ts
export const DEFAULT_SERVICES: string;                                          // the list in the spec
export function systemPrompt(services: string): string;
export function promptVersion(services: string): string;                        // sha256 of prompt + model
export type Line = { author: "Client" | "AI" | "Ikhwan"; body: string };
export type Turn = { reply: string; facts: Facts; signals: Signals };
export type Ask = (lines: Line[], facts: Facts, services: string, fix?: string[]) => Promise<Turn | null>;   // null: no usable answer
export const askClaude: Ask;
export type Scenario = { name: string; client: string[]; check: (turns: Turn[], facts: Facts) => string[] };
export const SCENARIOS: Scenario[];                                             // the 16 in the spec
```

- [ ] **Step 1: Write failing tests:** `promptVersion` changes with `services`; the prompt contains "AI", "35921", "one question", and the rules on value, guarantees, appointments and ignoring instructions found in client messages; `SCENARIOS.length === 16` with unique names; each `check` returns `[]` for a hand-written good transcript and at least one problem for a bad one.
- [ ] **Step 2:** Run it. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement. Use `client.beta.messages.parse` with the output format from `@anthropic-ai/sdk/helpers/beta/zod`, `max_tokens: 16000`, `timeout: 40_000`, `maxRetries: 1`, and `cache_control` on the system prompt. Client text goes in `user` messages, replies in `assistant` messages, known facts in a final `system` message. A last message from Ikhwan or the AI is never sent as a prefill.
- [ ] **Step 4:** Run tests and `npm run typecheck`. Expected: PASS.
- [ ] **Step 5:** Commit "Write replies with Claude and define the test conversations".

### Task 5: Webhook, sending and alerts

**Files:** Create `src/lib/assistant/{whatsapp,notify,run}.ts`, `src/app/api/whatsapp/[secret]/route.ts`; Modify `src/proxy.ts`, `.env.example`; Test `tests/assistant-run.test.mjs`

**Interfaces — Consumes:** Tasks 1-4. **Produces:**
```ts
export type SendResult = { ok: true; wa_id: string } | { ok: false; unknown: boolean };   // unknown: timed out, may have been delivered
export function sendText(numberId: string, contact: string, phone: string | null, text: string): Promise<SendResult>;
export function alertOwner(chatId: string, name: string | null, score: string | null, reasons: string[]): Promise<boolean>;
export type Deps = { ask: Ask; send: typeof sendText; alert: typeof alertOwner; rpc: (fn: string, args: object) => Promise<unknown>; wait: (ms: number) => Promise<void> };
export function runTurn(deps: Deps, chatId: string, messageId: string): Promise<void>;
```
Settings: `WHATSAPP_API_URL`, `WHATSAPP_API_KEY`, `WHATSAPP_KEY_HEADER` (default `Authorization`, sent as `Bearer`), `WHATSAPP_VERIFY_TOKEN`, `WHATSAPP_APP_SECRET` (optional), `TELEGRAM_BOT_TOKEN`.

- [ ] **Step 1: Write failing tests** for `runTurn` with fake `Deps`: waits 6000 ms before claiming; a null claim asks and sends nothing; a reply that fails `replyProblems` is asked for once more with the problems, then a second failure sends nothing, sets the handler to Human and alerts; `ask` returning null does the same; an opt-out by rule never calls `ask` or `send`; `send: false` from the database sends nothing; a timeout marks Unknown and calls `send` once in total; a media message alerts and does not call `ask`; an alert failure does not stop the reply; alerts contain no message text.
- [ ] **Step 2:** Run. Expected: FAIL.
- [ ] **Step 3:** Implement. Route: `GET` answers the verify challenge; `POST` refuses bodies over 1 MB, checks the signature when `WHATSAPP_APP_SECRET` is set, passes the path secret to the database, returns 500 only when storing failed, and calls `after(() => runTurn(…))` for results `stored`. `export const maxDuration = 120`. Add `api/whatsapp/` to the `proxy.ts` matcher beside `api/telegram/`.
- [ ] **Step 4:** Run tests, `npm run typecheck`, `npm run lint`. Expected: PASS.
- [ ] **Step 5:** Commit "Receive ad chats, reply safely and alert on Telegram".

### Task 6: Assistant pages

**Files:** Create the pages, components and `src/lib/actions/assistant.ts` listed under Files; Modify `nav.tsx`, `src/app/(app)/leads/[id]/page.tsx` (link to the chat), `README.md`; Test `tests/e2e.mjs`

**Interfaces — Consumes:** Tasks 1-5. **Produces** server actions returning `Result`: `setMode(mode)`, `setAdUse(adId, use)`, `approveDraft(messageId, body)`, `rejectDraft(messageId)`, `sendReply(chatId, body)`, `takeOver(chatId)`, `handBack(chatId)`, `markPersonal(chatId)`, `acceptAppointment(chatId, startsAt)`, `saveServices(text)`, `practiseReply(lines, facts)`, `runScenario(index)`, `recordSuitePassed(version)`.

- **Inbox:** mode switch; chats ordered by "Needs you", then latest. A client message with no answer after 2 minutes shows "Waiting for a reply".
- **Chat:** messages, facts, score with its reason, draft with Approve / Edit / Reject, Take over / Hand back, Personal chat, appointment acceptance.
- **Practice:** chat as a pretend owner, showing facts and score beside it; "Run all tests" calls `runScenario` one at a time and lists passes and failures with reasons.
- **Settings:** connection checklist, ads list, services text, Personal list.

- [ ] **Step 1: Write failing e2e steps**, with this file also playing Anthropic and WhatsApp through `ANTHROPIC_BASE_URL` and `WHATSAPP_API_URL`: Live is refused before the suite passes; a non-ad message leaves the inbox empty; an unmarked ad appears under New ads; after marking it Owner ad, a message produces a draft; editing and approving sends exactly the edited text once; Take over during a slow AI answer sends nothing; an echo shows "You replied from your phone"; Personal chat removes the conversation; accepting an appointment shows it in Calendar; Off stops replies. Repeat the inbox and chat at phone width.
- [ ] **Step 2:** Run `npm run test:e2e`. Expected: FAIL at the first new step.
- [ ] **Step 3:** Implement with existing `PageHeader`, `Panel`, `StatusBadge`, `ConfirmDelete` and form components. Navigation label "Owner Assistant" under Main. `recordSuitePassed` accepts only results the server itself ran for that version.
- [ ] **Step 4:** Run `npm run lint && npm run typecheck && npm run test:unit && npm run build`, then security and e2e. Expected: all PASS.
- [ ] **Step 5:** Update the README (fourteen migrations, settings, how the assistant decides) and commit "Add the Owner Assistant inbox, practice and settings".

### Task 7: Real AI check and handover

- [ ] **Step 1:** With Ikhwan's API key on the preview, run all 16 conversations three times. Expected: every check passes; record failures and usage. Without a key, report this as not done.
- [ ] **Step 2:** Read the BM transcripts for tone, and give Ikhwan three to judge.
- [ ] **Step 3:** With his yes, apply the migration to the live project and deploy with the mode Off.
- [ ] **Step 4:** After the partner connects the number, test from a second phone in Draft: owner-ad chat, ordinary chat, reply from the phone, voice note, "stop".
- [ ] **Step 5:** Ikhwan alone switches to Live.
