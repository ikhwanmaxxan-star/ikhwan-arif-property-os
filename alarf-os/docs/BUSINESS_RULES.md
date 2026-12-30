# Business rules

What the system does today. The code is `src/lib/calc.ts` unless another file is named.

## The deal
The owner agrees to a net price. Al-Arf pays the renovation and selling costs, sells for more, pays the owner the net price and keeps the rest.

## Project figures
| Figure | Rule |
|---|---|
| Capital paid out | All expenses recorded in the project, including money paid early to the owner |
| Cost | Expenses, without early payments that come off the net price (`advance`) |
| Still to pay | For renovation, agent and lawyers: expected cost less what is recorded, never below zero |
| Lowest safe price | The higher of net price and advances + cost + still to pay (unsold only) |
| Profit | Sale price − lowest safe price. Unsold: target price instead, marked as an estimate |
| ROI | Profit ÷ (capital paid out + still to pay, unsold only) × 100 |
| Owed to the owner | Net price − advances, never below zero |

- No price means no profit figure, not zero. No capital means no ROI.
- Both lawyers share one expense category, so they are compared together.
- Renovation budget counts four categories: renovation, building materials, labour, furniture. Warning from 80%, and when passed.

Example with invented figures: net price RM200,000, expenses RM40,000, sold for RM300,000. Lowest safe price RM240,000, profit RM60,000, ROI 60,000 ÷ 40,000 = 150%.

## Time
- **Days to sell:** from the later of "renovation finished" and "advertised from", or from the first signature if neither is known, to the booking.
- **Waiting:** from the first signature of an unsold house. "Long" from 90 days, "late" from 180.
- **Agreements:** the dashboard warns from 60 days before the mutual agreement or PA ends.
- **Sale steps:** booking, SPA, loan approved, money received. Profit is pending until money is received.

## Totals and target
Only sold projects count as profit. Profit belongs to the month of the booking (`src/lib/goal.ts`). Each year has its own target.

## Deal calculator (`src/lib/deal.ts`)
Highest net price = sale price − renovation with its reserve − agent and lawyer fees − profit wanted, rounded down to the ringgit. It uses the same sums as a project.

## Finance (`src/lib/finance.ts`)
- Every entry belongs to a ledger, which sets the direction of the money and how it usually counts for tax.
- Taxable estimate = profit of houses sold in the year + other income − salaries on payslips − deductible costs. It is a guide and not a tax return.
- Loan principal is neither income nor a cost; only interest is a cost. Loan balance = received − repaid.
- Project costs stay in the project and are not entered again in Finance.
- The financial year starts in the month chosen in Settings.

## Vouchers and payslips
Vouchers of one expense cannot add up to more than the expense. Numbers are never reused. A mistake is cancelled with a reason. EPF, SOCSO, EIS and tax amounts are typed in, not worked out.

## Open decisions
1. **ROI.** Today it is profit over money Al-Arf paid out. OS 2.0 defines it as profit over total project cost, which includes the owner's net price. In the example above that is 60,000 ÷ 240,000 = 25%. Suggested: show both, named "Return on our money" and "ROI on total cost".
2. **Income date for tax.** Today it is the booking date.
