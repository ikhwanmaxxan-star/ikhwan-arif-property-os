@AGENTS.md

# Al-Arf OS

Internal system of Al-Arf Sdn. Bhd., which renovates houses and sells them for their owners. One owner, one login today. Start with `README.md`, then `docs/`:

- `docs/IMPLEMENTATION_PROGRESS.md`: the OS 2.0 roadmap and what is done
- `docs/BUSINESS_RULES.md`: every formula, and decisions still open
- `docs/DATA_DICTIONARY.md`: tables, views and database functions
- `docs/SYSTEM_AUDIT.md`, `docs/FEATURE_GAP_ANALYSIS.md`: the Phase 00 audit

## How the business works
Al-Arf does not buy the houses. It signs a mutual agreement and a power of attorney at a **net price** for the owner, pays for the renovation, sells for more and keeps the difference. "Purchase price" in the OS 2.0 prompts means this net price, and it is paid out of the sale, not up front.

## Rules
- Inspect the existing implementation before editing. Reuse components and architecture; no duplicate modules or tables.
- Preserve all existing data and working features. Never reset a production database. Never put made-up figures in production.
- Keep the Al-Arf branding and design language. The interface is in English; stored Malay values are shown through `en()` in `src/lib/words.ts`.
- Use MYR, Malaysian dates and the Kuala Lumpur time zone (`today()` in `src/lib/calc.ts`).
- Use reversible migrations: a new numbered file each time, with the statements that undo it in a comment. Never edit one that has been applied.
- Enforce permissions on the server, in row level security, not only in the interface.
- Never expose secrets or credentials. **The repository is public**: no real names, addresses, phone or account numbers, staff data, project names or company figures in code, tests, docs or commit messages.
- No paid services and no production deployment without the owner's approval. Pushing to `main` deploys.
- Money sums live in `src/lib/calc.ts`, `src/lib/finance.ts`, `src/lib/deal.ts` and `src/lib/goal.ts`. Do not work out profit anywhere else. A missing price stays "unknown", never zero.
- Test each phase: `npm run typecheck`, `npm run lint`, `npm run test:unit`, `npm run build`, and `npm run test:e2e` on an empty **local** database.
- After each phase update `IMPLEMENTATION_PROGRESS.md`, and the rules and dictionary when they change.
- Do one phase at a time and stop when it is complete. Do not start a later phase unless told to.
