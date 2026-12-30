# Feature gap analysis (Phase 00)

"Partial" means partially implemented. No whole module is duplicated; overlaps are named where they exist.

| Area | Feature | Status | Notes |
|---|---|---|---|
| Finance | Project profit, ROI, lowest safe price | Needs improvement | Correct for the net price model; the ROI definition is open |
| Finance | Expected against paid costs | Partial | Renovation, agent and lawyer only |
| Finance | Margin, cash-on-cash, annualised ROI, daily holding cost | Missing | Phase 01 |
| Finance | Payment vouchers, payslips | Complete | Numbered, cancelled instead of deleted; still lost if the project is deleted |
| Finance | Tax deductions | Complete | A guide only; the accountant decides |
| Finance | Loans | Partial | Balance and interest; no schedule or due dates |
| Finance | Costs in projects and in Finance | Duplicated | Two places accept the same kind of cost |
| Finance | Cash balance, forecast, what-if | Missing | Phase 04 |
| Finance | Budget revisions, variation orders | Missing | Phase 03 |
| Projects | Project record with money, photos, files, sale steps | Complete | The base for Property 360 |
| Projects | Activity history | Missing | A timeline of key dates exists; changes are not kept |
| Projects | Stages | Partial | Four statuses and four sale steps |
| Projects | Tasks, dependencies, delay reasons | Missing | Phase 08 |
| Projects | Agreement and PA end dates | Needs improvement | Warned on the dashboard from 60 days, not on the phone |
| Acquisition | Deal calculator with highest net price | Complete | |
| Acquisition | Deal scenarios | Partial | Two lower sale prices |
| Acquisition | Deal pipeline, due diligence, comparable sales | Missing | Phase 05 |
| Renovation | Budget with warnings | Complete | At 80% and when passed |
| Renovation | Contractors, quotations, claims, defects, retention | Missing | Payee names are typed as text; Phase 09 |
| Sales | Sale page, posters, videos, captions | Complete | |
| Sales | Buyers, viewings, offers, follow-ups | Missing | Phase 10 |
| Sales | Failed bookings | Missing | A sale is reversed by hand and leaves no trace |
| Capital | Investors | Missing | Phase 11; needed only if outside money is used |
| Control | Roles, approvals, limits, audit history | Missing | Phase 06; needs company ownership of rows |
| Dashboard | Profit, target, waiting time, alerts | Needs improvement | Lacks cash and commitments; Phase 07 |
| Dashboard | Yearly profit target | Complete | |
| Reports | Excel export and file backup | Complete | Made by hand |
| Reports | Comparisons by area, type or contractor | Missing | Needs more sold houses to mean anything; Phase 12 |
| Staff | Records and payslips | Complete | |
| Staff | KPI, meetings, SOP | Missing | Phase 13 |
| Notifications | Nightly reminder and list | Partial | No snooze, priority or due dates |
| Assistant | Ask Al-Arf | Missing | Phase 14; needs a paid AI provider to answer in free text |

## Adjusting the prompts to Al-Arf
- Houses are not bought, so purchase financing, vacant possession and cash-on-cash return on a purchase do not apply unless the business starts buying.
- Approvals prevent self-approval. With one user every request would be stuck, so Phase 06 has value only once another person signs in.
- Investor tools have value only if outside investors exist.
- Analytics by area or contractor need more finished projects before the figures can be trusted.

## Suggested order
The numbered order works, but these give value sooner: 01, 04, 05, 10, 03, 09, 07. Then 02, 08 and 12. Phases 06 and 13 when staff sign in, 11 when there are investors, 14 last. The owner decides.
