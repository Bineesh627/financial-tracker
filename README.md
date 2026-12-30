# Ledgerly: personal finance & wealth


## Screenshot

![Ledgerly dashboard in demo mode](docs/screenshot.svg)

Next.js 15 (App Router, TypeScript), Tailwind CSS, Recharts, Supabase (Postgres, Auth, Storage).
Responsive from phone to desktop: sidebar on large screens, drawer and bottom tabs on phones.

## Demo

No public deployment is available yet. See the screenshot above for the dashboard in demo mode, or run it locally:

```bash
git clone https://github.com/Bineesh627/financial-tracker.git
cd financial-tracker
npm install
npm run dev
```

Then open `http://localhost:3000`. With no environment variables the app runs in demo mode with sample data kept in your browser.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000
```

With no environment variables the app runs in **demo mode**: sample data is kept in your browser
(Settings can restore or clear it). Nothing leaves your machine.

## Install it as an app

Ledgerly is an installable web app (PWA). Deploy it over HTTPS (for example on Vercel) or run it locally, then open it in Chrome or Edge:
use **Settings > Get the app** or the **Install app** button in the sidebar. On iPhone/iPad use Share > Add to Home Screen.
Once installed it opens in its own window and reopens offline with the pages you have already visited.

## Connect Supabase

1. Create a Supabase project.
2. Run `supabase/migrations/0001_init.sql` in the SQL editor, then `0002_leads_followups.sql` (leads, follow-ups and the pending-payments view), then `0003_savings_goals.sql` (savings goals), then `0004_payables.sql` (loans & payables), then `0005_interest_category.sql`, then `0006_gifts.sql` (money received that is not income). Run each once, in that order.
3. Copy `.env.example` to `.env.local` and fill in the project URL and anon key.
4. Create **your own first login** in Supabase: Authentication > Users > Add user (tick Auto Confirm). The app has no sign-up page, only sign-in.
   Then turn off public sign-ups: Authentication > Sign In / Providers > turn off "Allow new users to sign up".
   The first person to sign in becomes the Owner. To add others, open **User Management > Add user**, enter their name, email, role and a password: the login is created for them. This needs `SUPABASE_SERVICE_ROLE_KEY` in `.env.local` (and in your host's environment variables when deployed). Owners and Admins can also set a new password for anyone from the Edit screen.
5. Restart `npm run dev` and sign in.

## How the money logic works

- **No duplicate entries.** The ledger is derived from Income payments, Expenses, Loans, Investments and
  Transfers (a SQL view in the database). One event lives in one table, so it can only be counted once.
- **Transfers** move money between accounts and are never counted as income or expenses.
- **Account balance** = opening balance + posted transactions. It is never typed in.
- **Income status** follows payments: Partial once something is received, Fully Paid when the agreed value is met.
- **A loan is settled only at zero outstanding.** Status is derived from repayments, and repayments above the
  balance are rejected (in the UI and by a database trigger).
- **Realized vs unrealized.** Held assets show unrealized gain; sold assets show realized gain. They are reported separately.
- **No market prices are assumed.** Update an investment's value by hand; each update is saved as a dated valuation.
- **Net worth** = cash + portfolio value + loans owed to you. Receivables are left out until they are paid.
- Dashboard flows (income, expenses, cash flow, charts) follow the date range. Balances show where things stand today.

## Leads, follow-ups and pending payments

- All four live on one page, **Leads & Clients** (`/crm`), as tabs: Leads, Follow-ups, Pending Payments, Contacts & Clients. The old URLs redirect there.
- **Leads**: a pipeline (New, Contacted, Proposal Sent, Negotiation, Won, Lost). A lead can only be marked Lost with a reason.
  Marking one Won offers to create the client and an income record in one step.
- **Follow-ups**: one list for lead and payment reminders, grouped as overdue, today and upcoming.
- **Pending Payments**: what clients owe for confirmed work, grouped by client and aged (not due, 1-30, 31-60, 60+ days late),
  with a ready-written WhatsApp reminder. Its total always matches Outstanding Receivables on the dashboard.

## Savings goals

- **Savings Goals** (sinking funds): a name, target amount, target date and a linked destination account.
- **Add funds** is an ordinary account transfer (from any account into the goal's account), tagged with the goal.
  It shows in Transactions as an Account Transfer, so it never counts as an expense and never changes net worth.
- **Saved amount is derived**: the sum of transfers tagged with the goal. Deleting such a transfer lowers it.
- **Monthly saving needed** = remaining amount divided by the months left to the target date.
- **Spend goal** records the real purchase as an Expense from the linked account and moves the goal to Purchased.
- Deleting a goal keeps the money where it was moved and keeps its transfers; they just lose the goal tag.

## Loans & Payables (money you owe)

Not to be confused with **Receivable**, which is money you lent to others.

- **Borrowing**: if you credit the borrowed amount to an account it is logged as a **Loan Inflow**, never as Income.
- **Record payment**: you enter the total paid and the interest part. The principal part is logged as a **Debt Repayment**
  (not an Expense). The interest part becomes a normal Expense under **Interest & Fees**.
- **Remaining balance** = borrowed amount minus principal repaid. It is derived, and principal repaid can never exceed the amount borrowed.
- **Net worth** subtracts what you still owe. Borrowing into an account adds cash and debt together, so it changes nothing by itself.
- Deleting a payment also removes the interest expense it created; deleting a debt removes its payments and their interest expenses.

## Money received that is not income

For a gift, refund or reimbursement (nothing to repay, nothing earned): **Transactions > Money received**.
It raises the account balance and net worth but is never counted as income, so income and savings-rate figures stay honest.

## Roles

| Role | Can do |
| --- | --- |
| Owner / Admin | Everything, including users and settings |
| Editor | Add and change financial records |
| Viewer | Read only |

Enforced in the UI and by Postgres row-level security.

## Structure

```
src/app/            one folder per module (income, expenses, loans, investments, ...)
src/components/     shell, UI primitives, charts, pickers
src/lib/calc.ts     all financial calculations
src/lib/reports.ts  the 11 reports
src/lib/store.tsx   data layer (Supabase or demo storage)
supabase/migrations schema, views, triggers, RLS, storage policy
```

## Notes

- Your "Financial Tracker.xlsx" wasn't available to me, so categories, types and statuses come from the project
  brief. Importing the workbook's rows is a natural next step.
- Reports and tables export to CSV, Excel and PDF.

## Architecture

```mermaid
flowchart LR
    U[User phone / desktop] --> N[Next.js 15 PWA<br/>TypeScript + Tailwind]
    N --> C[Recharts dashboards]
    N --> SB[(Supabase Postgres)]
    N --> SA[Supabase Auth]
    N --> SS[Supabase Storage]
    SB --> M[Money logic<br/>balances, wealth, reports]
    M --> C
```

## Highlights

- Ledgerly personal finance and wealth tracker, responsive from phone to desktop as a PWA.
- Demo mode so reviewers can explore the product logic without an account.
- Supabase Postgres, Auth and Storage behind a Next.js 15 App Router frontend.
- Charts and reports with Recharts, money logic documented in this README.

<!-- TODO screenshots: dashboard, transactions, wealth/reports view, mobile bottom-tab view. Add live demo link when deployed. -->
