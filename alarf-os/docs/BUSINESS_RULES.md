# Business rules

What the system does today. The code is `src/lib/calc.ts` unless another file is named.

## The deal
The owner agrees to a net price. Al-Arf pays the renovation and selling costs, sells for more, pays the owner the net price and keeps the rest.

The net price is normally paid **out of the sale**, so it is a cost of the project but not capital that Al-Arf puts in.

## Project figures (`calc.ts`, `returns.ts`)
There is one profit in the app, from `money()`. `position()` adds returns, cash and stage to it.

| Figure | Rule |
|---|---|
| Capital paid | Expenses recorded − refunds, including money paid early to the owner. Cancelled records never count |
| Cost paid | Capital paid − early payments that come off the net price (`advance`) |
| Outstanding costs | For renovation, agent and lawyers: expected − paid, never below zero. Zero once marked "No more to pay" or the project is closed |
| Capital needed in total | Capital paid + outstanding costs |
| Total project cost, and lowest price without a loss | The higher of net price and money already paid to the owner + cost paid + outstanding costs |
| Profit | Sale price − total project cost. Unsold: target price instead |
| Return on Al-Arf capital (**the app's ROI**) | Profit ÷ capital needed in total × 100 |
| ROI on total project cost | Profit ÷ total project cost × 100 |
| Profit margin | Profit ÷ sale price × 100 |
| Simple annualised return | Return on Al-Arf capital × 365 ÷ days. Not compounded |
| Average profit per month | Profit ÷ calendar months |
| Costs against plan | For each planned cost: (paid + outstanding) − expected |
| Holding cost per day | (Bills and maintenance + loan interest) ÷ days so far |
| Capital recovery | Days from the first expense to the sale money received in full |
| Cash return | Al-Arf cash ÷ capital paid × 100, only once cash has been received |

- **Missing is not zero.** No price: no profit or return. No capital: no return on capital. An unsold project lists the expected costs not entered yet.
- **An advance counts once.** It is capital when paid, and part of the net price in the cost. It is never added to the net price.
- Both lawyers share one expense category, so they are compared together.
- Renovation budget counts four categories: renovation, building materials, labour, furniture. Warning from 80%, and when passed.
- Policies (365 days, 80%, 90 and 180 days, 14 days for duplicates) are in `POLICY` in `calc.ts`.

**Definition kept from before:** ROI was profit ÷ (capital paid + costs still to pay while unsold). The only change is that costs still to pay now also count after the sale.

**Time convention.** From the earliest of deal date, first signature and first expense, to the day the sale money is received in full. A sold project still waiting for money counts to today and is marked so. Unsold projects show no annualised or monthly figure. Months are whole calendar months plus the remaining days as a share of the next one, so 1 January to 1 July is 6.

**Example** with invented figures: net price RM200,000, costs RM40,000, sold for RM300,000, 1 January to 1 July. Profit RM60,000. Return on Al-Arf capital 60,000 ÷ 40,000 = 150%. ROI on total cost 60,000 ÷ 240,000 = 25%. Margin 20%. Annualised 150 × 365 ÷ 181 = 302.5%. Per month RM10,000.

## Stages of profit
| Stage | When | Meaning |
|---|---|---|
| Projected profit | Not sold | At the target price |
| Booked profit | Sold, money not all received | At the sale price, less outstanding costs. Not cash |
| Profit, paid in full | Sale money received in full | Costs may still be outstanding |
| Final profit | Closed | Nothing left to pay or receive. Locked until reopened |

Selling a house never raises its profit by itself: outstanding costs stay until paid, marked as finished, or the project is closed.

**Closing** needs the sale money received in full, the owner paid in full, and a closing date. The app also asks for outstanding costs to be paid or marked as finished first.

## Sale money
- Kinds: received from the buyer, returned to the buyer, paid to the owner. None is income twice, a cost, or Al-Arf capital.
- Cash received = received − returned. If no payment was recorded one by one, "Money received" stands for the whole price, as in older projects.
- The owner's share comes first: Al-Arf cash = cash received − paid to the owner − still owed to the owner (up to what is held) − capital paid.
- The owner cannot be paid more than is owed, or more than the buyer has paid. If Al-Arf pays the owner from its own money, it is an expense.

## Records are kept
Expenses, Finance entries, sale money, vouchers and payslips are cancelled with a reason, never deleted. A project with any of these, or that was sold, can only be archived. Archiving hides it from working lists, warnings and forecasts. Its profit, tax and Excel records stay.

## One cost, one record (`src/lib/duplicates.ts`)
A cost of a flip house belongs in its project; Finance is for the company. A pair is flagged when a project expense and a Finance entry have the same amount, are within 14 days, and are the same kind of cost (loan interest, agent, advertising, legal, tax and stamp duty, renovation, bills) or name the same payee. Two records in one place are flagged when the date, kind, amount and payee are the same. The app asks before saving, and Finance lists older pairs. **It never removes or leaves out a record by itself.**

## Time
- **Days to sell:** from the later of "renovation finished" and "advertised from", or from the first signature if neither is known, to the booking.
- **Waiting:** from the first signature of an unsold house. "Long" from 90 days, "late" from 180.
- **Agreements:** the dashboard warns from 60 days before the mutual agreement or PA ends.
- **Sale steps:** booking, SPA, loan approved, money received. Profit is pending until money is received.

## Totals and target
Only sold projects count as profit, after their outstanding costs. Profit belongs to the month of the booking (`src/lib/goal.ts`). "Profit received" counts only sales paid in full. Each year has its own target.

## Deal calculator (`src/lib/deal.ts`)
Highest net price = sale price − renovation with its reserve − agent and lawyer fees − profit wanted, rounded down to the ringgit. It uses the same sums as a project.

## Finance (`src/lib/finance.ts`)
- Every entry belongs to a ledger, which sets the direction of the money and how it usually counts for tax.
- Taxable estimate = profit of houses sold in the year + other income − salaries on payslips − deductible costs. It is a guide and not a tax return.
- The estimate uses the booking date and **recorded** costs only, exactly as before Phase 01. Outstanding costs are mentioned beside it but not deducted.
- Loan principal is neither income nor a cost; only interest is a cost. Loan balance = received − repaid.
- Project costs stay in the project and are not entered again in Finance.
- The financial year starts in the month chosen in Settings.

## Vouchers and payslips
Vouchers of one expense cannot add up to more than the expense. Numbers are never reused. A mistake is cancelled with a reason. EPF, SOCSO, EIS and tax amounts are typed in, not worked out.

## Property 360 (`src/lib/property.ts`)
- **Reference number** is the project number. It never changes.
- **Responsible person** is a member of staff, or the owner of the company when none is chosen.
- **Total project cost** = net price + costs paid + expected costs still to pay. **Paid out so far** = Al-Arf capital + what the owner was paid from the sale.
- **Days held** counts from the first of: deal date, either signing date, first expense. It stops when the sale money is in.
- **Holding cost per day** = bills and loan interest ÷ days held. It is blank when neither is recorded.
- **Warnings**, for a house that is not sold: an agreement or PA ending within 60 days (urgent from 30), money paid out with no signing date, a projected loss, and renovation spending from 80% of the budget. For any house: a loss, and a task past its due date.
- **Still to do**: what closing needs, a signed agreement or PA not uploaded, no target price, an expected cost not entered, receipts missing.
- An archived project shows neither.
- **Timeline** is read from the dates in the records, so it covers the past. Cancelled records are left out.
- **Activity history** starts on the day migration 17 is applied. The database writes it and the app cannot edit it. It goes only when a mistaken project without records is deleted.
- A task due today or earlier is in the reminders until it is done.

## Cash flow (`src/lib/cash.ts`)
- **Cash now** = the last bank balance the owner entered + everything recorded after it. A record dated earlier is taken as already inside that balance. One of the same day counts only if it was keyed in later. Costs the director paid personally never count.
- **Cash you can use** = cash now − sale money that belongs to house owners.
- **Nothing is counted twice.** A plan linked to a house takes the place of the same amount in that house's estimate. A loan plan replaces that lender's estimated instalments. A monthly company plan is taken off the average running costs. A plan that matches a recorded payment (same direction and amount, within 14 days, keyed in after the plan) is left out, and the owner is told.
- **Unsold house**: the budget left is spread until the work ends. The target price arrives after the renovation, selling and payment days in Settings, or on the date the owner chose. The owner's net price, agent and lawyer fees go out the same day. With no target price the sale is not counted.
- **Late money** is moved to 30 days from today, never to tomorrow. **Late payments** are counted today.
- **Room to spend** = the lowest balance ahead − the reserve. It is shown for sales as planned (12 months) and with no unsold house sold (6 months).
- **If no money comes in** counts every payment except those that wait for a buyer's money.
- The **what-if** works on a copy in the browser. Nothing is saved.
- **Company tax is not forecast.** The owner adds it as a planned payment.

## Open decisions
1. **Income date for tax.** Today it is the booking date. The accountant should confirm.
2. **Deposit kept when a buyer pulls out.** Record it in Finance as other income. There is no special record for it yet.
3. **Company costs shared between houses.** They stay in Finance and are not spread over projects.
