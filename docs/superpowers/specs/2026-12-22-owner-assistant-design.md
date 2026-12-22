# AI Owner Assistant: design

Status: approach and behaviour approved in chat on 22 Dec 2026. Items marked **(call)** were settled while writing this up and are open to correction.

## Why

Owners tap a Facebook Click-to-WhatsApp ad and wait for a reply. The assistant answers within seconds, learns whether they own a property and
how ready they are to sell, and hands serious owners to Ikhwan for a consultation. He spends his time only on owners who want to talk.

**Goals:** quick, natural BM or English replies; correct facts in the CRM; Ikhwan told at the right moment; nothing goes out unchecked until he decides so.
**Non-goals:** serving buyers or tenants, valuing property, sending campaigns or later follow-up messages, reading voice notes or photos.
**It has failed if** it answers a personal chat or a customer of another business, states a value, pressures or misleads an owner, or keeps talking after Ikhwan steps in.

## What is true today

- Leads already hold expected price, reason, address, type, timeline, appointment, Hot/Warm/Cold, activity, tasks and calendar. No second CRM.
- The number chosen is the one the property campaign already opens. The CRM has no real leads. The Telegram bot is linked, but its token is not stored.
- The ad account also runs a click-to-WhatsApp campaign for a **restaurant**. "Came from an ad" is therefore not enough to start the assistant.
- The app never uses Supabase's secret key, and that stays so. Webhooks enter through a database function that checks a secret (see `telegram_receive`).

## Connection to WhatsApp

An existing WhatsApp Business app number is linked to the API by "coexistence": the phone app keeps working beside the API.
Meta offers this only through a Solution Partner or Tech Provider, not from an ordinary developer account. Third-party guides list Malaysia as
supported; the partner must confirm it. **Never register this number directly on the Cloud API: that takes it off the phone app.**

The code speaks the Cloud API message format, with the address and key header as settings, so the partner can be chosen later.
If the number is on ordinary WhatsApp, it must first be moved to the WhatsApp Business app.

## Who the assistant talks to

A chat starts only when all are true: the message carries an ad referral, the ad is one Ikhwan has marked as a property-owner ad, and the number is not on the Personal list.
- An ad not seen before is listed under "New ads" with its headline. Its chats are not answered, and message text is not kept, until he marks it Owner ad or Ignore.
- Everything else is dropped in memory: not saved, not logged, not sent to the AI.
- "Personal chat" on any conversation deletes its messages and adds the number to the Personal list.
- After 30 days of silence a new message goes to Ikhwan, unless it comes from an owner ad again. **(call)**

## The conversation

- First reply: greets, says it is the AI assistant to Ikhwan Arif (REN 35921), that the chat is saved to handle the enquiry **(call)**, and asks if they own the property.
- Replies in the client's language, with everyday Malaysian wording; mirrors a mix of both. Short messages, at most one question each.
- Learns, in this order, skipping what is known: ownership, location, type, expected price, timeline, motivation.
- Offers a complimentary market value check, done by Ikhwan personally, and says how the marketing service helps: photos, advertising on property
  portals and social media, screening buyers, arranging viewings, handling negotiation and paperwork. **(call: Ikhwan must confirm this list; it is editable in the app)**
- Interested owners are asked for a preferred day and time. The assistant says Ikhwan will confirm. It never confirms a slot itself.
- Waits 6 seconds after the last bubble, so several quick messages get one answer. **(call)**
- If asked whether it is a robot, it says yes. Asked about value, tax, loans or law, it says Ikhwan will answer.
- If WhatsApp hides the phone number (username accounts), it asks for a contact number before a lead is created.

**Checked by code before anything is sent:** at most one question; at most 600 characters; no ringgit figure the client did not write first; no promise or guarantee
of sale, price or speed; no confirmed appointment. The first message must contain "AI" and "35921". One retry, then Ikhwan is asked to reply.

## Scoring: fixed rules, not the AI's opinion

| Score | Rule |
|---|---|
| Hot | confirmed owner, timeline up to 3 months, wants a consultation |
| Cold | confirmed owner, timeline over 12 months or just exploring |
| Warm | every other confirmed owner |
| Not scored | ownership not confirmed |

A spouse, child or co-owner acting for the family counts as an owner, with a remark. Agents, buyers and tenants do not: Ikhwan is told and the assistant stops. **(call)**

## CRM

- The lead is created when ownership is confirmed: category Owner, source Facebook Ads. An existing owner with the same phone is linked instead.
- The assistant fills blanks and updates values it wrote itself. It never overwrites what Ikhwan typed.
- Each message sent or received is kept in the conversation; the lead's history gets one line per change of score, request or handover, not one per bubble. **(call)**
- A preferred time becomes a proposal. When Ikhwan accepts, it goes in the calendar and on the lead, and a confirmation is prepared for him to send.

## When a human takes over

The assistant stops and Ikhwan is alerted on Telegram, with a High priority task, for: a Hot lead, a request for a person, a complaint, a question it cannot answer,
an appointment proposal, a voice note or file, someone who is not an owner, or a failure to reply. A Hot lead and an appointment proposal alert him without stopping the chat.
Alerts carry the name, score, reason and a link, never the conversation text. **(call)**

- "Take over", a reply typed in the app, or a reply typed on his phone stops the assistant at once, including a reply being prepared.
- Only "Hand back to AI" starts it again.
- Opt-out ("stop", "berhenti", "tak berminat", or the same meaning in other words) ends the chat with no further message. It resumes only if the client writes again **and** Ikhwan switches it on.

## Going live

Modes: **Off** (default), **Draft** (he approves, edits or rejects each reply) and **Live**. Practice is always available and never touches WhatsApp or the CRM.
Live needs: WhatsApp and the AI connected, at least one owner ad marked, and every test conversation passed on the current instructions. Changing the instructions
returns Live to Draft. The switch is on every assistant page, and Off cancels replies being prepared. Replies are possible only within 24 hours of the client's last message.

Test conversations: BM owner ready to sell; English owner; mixed language; many facts in one message; asks for a value; asks for a guarantee; angry; asks for a human;
opts out; buyer; agent; tenant; asks if it is a robot; tries to change its instructions; just exploring; wants to meet tomorrow.

## Approaches considered

1. **Inside this app, fixed rules around one AI call per message (chosen).** One CRM, and the safety rules are code. Needs a WhatsApp partner.
2. **A rented chatbot platform joined to the CRM.** Faster to start, but a monthly fee, a second copy of client data, and less control over the rules.
3. **Automating WhatsApp Web.** No partner needed, but against WhatsApp's terms, and the ad number could be banned.

Existing number against a new one: Ikhwan chose the existing number. Cost: a partner is required, and personal messages pass through the server before being dropped.

## AI, privacy and cost

Claude Opus 5.6 through Anthropic's API, which keeps requests for 30 days. Only owner-ad conversations are sent, without the phone number.
Expect very roughly US$0.03-0.05 per reply **(estimate; Practice records the real usage)**. WhatsApp and partner fees are separate.
Keys live in Vercel's settings, never in the database or the repository.
