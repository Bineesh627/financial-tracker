import {
  addDays, endOfDay, endOfMonth, endOfWeek, endOfYear, isWithinInterval, parseISO, startOfDay, startOfMonth,
  startOfWeek, startOfYear, format, subMonths, differenceInCalendarDays,
} from "date-fns";
import type { DB, Goal, Payable, PayablePayment, Transfer, Income, IncomePayment, Investment, Loan, LoanRepayment, LedgerRow } from "./types";
import { daysOverdue, todayISO } from "./format";

/* ------------------------------ date ranges ------------------------------ */

export type RangeKey = "today" | "week" | "month" | "year" | "custom";
export interface DateRange { from: Date; to: Date }

export function rangeFor(key: RangeKey, custom?: { from: string; to: string }): DateRange {
  const now = new Date();
  switch (key) {
    case "today": return { from: startOfDay(now), to: endOfDay(now) };
    case "week": return { from: startOfWeek(now, { weekStartsOn: 1 }), to: endOfWeek(now, { weekStartsOn: 1 }) };
    case "month": return { from: startOfMonth(now), to: endOfMonth(now) };
    case "year": return { from: startOfYear(now), to: endOfYear(now) };
    case "custom": {
      const f = custom?.from ? parseISO(custom.from) : startOfMonth(now);
      const t = custom?.to ? parseISO(custom.to) : now;
      return { from: startOfDay(f), to: endOfDay(t) };
    }
  }
}

export const inRange = (iso: string | null | undefined, r: DateRange) => {
  if (!iso) return false;
  try { return isWithinInterval(parseISO(iso), { start: r.from, end: r.to }); } catch { return false; }
};

/* -------------------------------- income --------------------------------- */

export function incomeSummary(income: Income, payments: IncomePayment[]) {
  const received = payments.filter((p) => p.income_id === income.id).reduce((s, p) => s + p.amount, 0);
  const remaining = Math.max(income.agreed_value - received, 0);
  const completion = income.agreed_value > 0 ? Math.min((received / income.agreed_value) * 100, 100) : 0;
  return { received, remaining, completion };
}

/** Status is derived from payments so it can never disagree with the money. "Pending Clearance" and
 *  "Upcoming / Possible" are manual states that are only kept while nothing has been received. */
export function derivedIncomeStatus(income: Income, received: number) {
  if (income.agreed_value > 0 && received >= income.agreed_value) return "Fully Paid" as const;
  if (received > 0) return "Partial / Advance" as const;
  if (income.status === "Pending Clearance" || income.status === "Upcoming / Possible") return income.status;
  return "Fully Unpaid" as const;
}

/* --------------------------------- loans --------------------------------- */

export function loanSummary(loan: Loan, repayments: LoanRepayment[]) {
  const repaid = repayments.filter((r) => r.loan_id === loan.id).reduce((s, r) => s + r.amount, 0);
  const outstanding = Math.max(loan.amount - repaid, 0);
  const status = outstanding === 0 ? ("Fully Settled" as const) : repaid > 0 ? ("Partially Repaid" as const) : ("Pending" as const);
  const overdue = outstanding > 0 ? daysOverdue(loan.expected_date) : 0;
  return { principal: loan.amount, repaid, outstanding, status, overdue };
}

/* ------------------------------ payables (debts) ------------------------- */

export function payableSummary(p: Payable, payments: PayablePayment[], today = todayISO()) {
  const mine = payments.filter((x) => x.payable_id === p.id);
  const interestPaid = mine.reduce((s, x) => s + x.interest_portion, 0);
  const principalPaid = mine.reduce((s, x) => s + (x.amount - x.interest_portion), 0);
  const remaining = Math.max(p.principal - principalPaid, 0);
  const cleared = remaining <= 0;
  const daysToDue = p.due_date ? differenceInCalendarDays(parseISO(p.due_date), parseISO(today)) : null;
  const monthsLeft = daysToDue !== null && daysToDue > 0 ? Math.max(1, Math.ceil(daysToDue / 30.4375)) : 0;
  return {
    interestPaid, principalPaid, remaining, cleared,
    paidPct: p.principal > 0 ? Math.min((principalPaid / p.principal) * 100, 100) : 0,
    daysToDue, overdue: !cleared && daysToDue !== null && daysToDue < 0,
    /** what to pay each month to be done by the target date */
    suggestedMonthly: cleared ? 0 : monthsLeft > 0 ? Math.ceil(remaining / monthsLeft) : remaining,
    payments: mine.length,
  };
}

/* ------------------------------ investments ------------------------------ */

export function investmentSummary(inv: Investment) {
  const value = inv.sold ? 0 : inv.current_value;
  const unrealized = inv.sold ? 0 : inv.current_value - inv.invested_capital;
  const realized = inv.sold ? (inv.sale_proceeds ?? 0) - inv.invested_capital : 0;
  const base = inv.invested_capital || 1;
  const gainPct = ((inv.sold ? realized : unrealized) / base) * 100;
  return { value, unrealized, realized, gainPct };
}

/* -------------------------------- ledger --------------------------------- */
/** The ledger is derived from source records, so one real-world event can only ever appear once. */
export function buildLedger(db: DB): LedgerRow[] {
  const rows: LedgerRow[] = [];
  const clientOf = (id: string) => db.contacts.find((c) => c.id === db.incomes.find((i) => i.id === id)?.client_id)?.name;

  for (const p of db.income_payments) {
    const inc = db.incomes.find((i) => i.id === p.income_id);
    rows.push({
      key: `ip:${p.id}`, date: p.payment_date, type: "Income",
      description: `${inc?.project_name ?? "Income"}${clientOf(p.income_id) ? ` · ${clientOf(p.income_id)}` : ""}`,
      account_id: p.account_id, signed: p.amount, amount: p.amount, reference: p.reference, source: "Income",
    });
  }
  for (const e of db.expenses) {
    if (e.is_bill && !e.paid) continue; // unpaid bills are reminders, not ledger entries
    rows.push({
      key: `ex:${e.id}`, date: e.expense_date, type: "Expense",
      description: `${e.category}${e.vendor ? ` · ${e.vendor}` : ""}`,
      account_id: e.account_id, signed: -e.amount, amount: e.amount, reference: e.reference, source: "Expense",
    });
  }
  for (const l of db.loans) {
    rows.push({
      key: `ld:${l.id}`, date: l.loan_date, type: "Loan Disbursement",
      description: `Loan to ${l.borrower_name}`, account_id: l.account_id, signed: -l.amount, amount: l.amount, source: "Loan",
    });
  }
  for (const r of db.loan_repayments) {
    const loan = db.loans.find((l) => l.id === r.loan_id);
    rows.push({
      key: `lr:${r.id}`, date: r.payment_date, type: "Loan Repayment",
      description: `Repayment · ${loan?.borrower_name ?? ""}`, account_id: r.account_id, signed: r.amount, amount: r.amount,
      reference: r.reference, source: "Loan",
    });
  }
  for (const i of db.investments) {
    rows.push({
      key: `ip:${i.id}`, date: i.investment_date, type: "Investment Purchase",
      description: i.name, account_id: i.account_id, signed: -i.invested_capital, amount: i.invested_capital, source: "Investment",
    });
    if (i.sold && i.sale_date) {
      rows.push({
        key: `is:${i.id}`, date: i.sale_date, type: "Investment Sale",
        description: i.name, account_id: i.account_id, signed: i.sale_proceeds ?? 0, amount: i.sale_proceeds ?? 0, source: "Investment",
      });
    }
  }
  // money borrowed: only when it was credited to an account. This is not income.
  for (const p of db.payables) {
    if (!p.credited_account_id) continue;
    rows.push({
      key: `pb:${p.id}`, date: p.start_date, type: "Loan Inflow",
      description: `Borrowed from ${p.lender_name}`, account_id: p.credited_account_id, signed: p.principal, amount: p.principal, source: "Payable",
    });
  }
  // principal repaid. The interest part is a normal Expense ("Interest & Fees"), so it is not repeated here.
  for (const x of db.payable_payments) {
    const principal = x.amount - x.interest_portion;
    if (principal <= 0) continue;
    const p = db.payables.find((q) => q.id === x.payable_id);
    rows.push({
      key: `pr:${x.id}`, date: x.payment_date, type: "Debt Repayment",
      description: `Repayment · ${p?.lender_name ?? "Debt"}`, account_id: x.account_id, signed: -principal, amount: principal, source: "Payable",
    });
  }
  // gifts, refunds and the like: they raise the balance but are not income
  for (const g of db.gifts ?? []) {
    rows.push({
      key: `gf:${g.id}`, date: g.received_date, type: "Other Money Received",
      description: `${g.kind}${g.from_name ? ` from ${g.from_name}` : ""}${g.notes ? ` · ${g.notes}` : ""}`,
      account_id: g.account_id, signed: g.amount, amount: g.amount, source: "Gift",
    });
  }
  for (const t of db.transfers) {
    rows.push({
      key: `tf:${t.id}`, date: t.txn_date, type: "Account Transfer",
      description: t.notes || "Account transfer", account_id: t.from_account_id, to_account_id: t.to_account_id,
      signed: 0, amount: t.amount, source: "Transfer",
    });
  }
  return rows.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

export function accountBalances(db: DB, ledger = buildLedger(db)) {
  const bal = new Map<string, number>();
  db.accounts.forEach((a) => bal.set(a.id, a.opening_balance));
  for (const r of ledger) {
    if (r.type === "Account Transfer") {
      if (r.account_id) bal.set(r.account_id, (bal.get(r.account_id) ?? 0) - r.amount);
      if (r.to_account_id) bal.set(r.to_account_id, (bal.get(r.to_account_id) ?? 0) + r.amount);
    } else if (r.account_id) {
      bal.set(r.account_id, (bal.get(r.account_id) ?? 0) + r.signed);
    }
  }
  return bal;
}

/* ------------------------------- dashboard ------------------------------- */

export function dashboard(db: DB, range: DateRange) {
  const ledger = buildLedger(db);
  const balances = accountBalances(db, ledger);
  const cash = Array.from(balances.values()).reduce((s, v) => s + v, 0);

  // flows within range (transfers excluded by construction)
  const incomeReceived = ledger.filter((r) => r.type === "Income" && inRange(r.date, range)).reduce((s, r) => s + r.amount, 0);
  const expenses = ledger.filter((r) => r.type === "Expense" && inRange(r.date, range)).reduce((s, r) => s + r.amount, 0);

  // point-in-time balances
  const receivables = db.incomes
    .filter((i) => i.status !== "Upcoming / Possible")
    .reduce((s, i) => s + incomeSummary(i, db.income_payments).remaining, 0);
  const loans = db.loans.map((l) => ({ l, ...loanSummary(l, db.loan_repayments) }));
  const outstandingLoans = loans.reduce((s, x) => s + x.outstanding, 0);

  const held = db.investments.filter((i) => !i.sold);
  const invested = held.reduce((s, i) => s + i.invested_capital, 0);
  const portfolio = held.reduce((s, i) => s + i.current_value, 0);
  const unrealized = portfolio - invested;
  const realized = db.investments.filter((i) => i.sold).reduce((s, i) => s + investmentSummary(i).realized, 0);

  const outstandingDebt = db.payables.reduce((s, p) => s + payableSummary(p, db.payable_payments).remaining, 0);

  // assets minus what you still have to pay back
  const netWorth = cash + portfolio + outstandingLoans - outstandingDebt;

  // monthly series (last 6 months, independent of range)
  const months = Array.from({ length: 6 }, (_, k) => subMonths(new Date(), 5 - k));
  const monthly = months.map((m) => {
    const r = { from: startOfMonth(m), to: endOfMonth(m) };
    const inc = ledger.filter((x) => x.type === "Income" && inRange(x.date, r)).reduce((s, x) => s + x.amount, 0);
    const exp = ledger.filter((x) => x.type === "Expense" && inRange(x.date, r)).reduce((s, x) => s + x.amount, 0);
    return { month: format(m, "MMM"), income: inc, expenses: exp, cashflow: inc - exp };
  });

  const byCategory = new Map<string, number>();
  db.expenses
    .filter((e) => !(e.is_bill && !e.paid) && inRange(e.expense_date, range))
    .forEach((e) => byCategory.set(e.category, (byCategory.get(e.category) ?? 0) + e.amount));

  const bySource = new Map<string, number>();
  db.income_payments.filter((p) => inRange(p.payment_date, range)).forEach((p) => {
    const t = db.incomes.find((i) => i.id === p.income_id)?.income_type ?? "Other";
    bySource.set(t, (bySource.get(t) ?? 0) + p.amount);
  });

  const allocation = new Map<string, number>();
  held.forEach((i) => allocation.set(i.asset_type, (allocation.get(i.asset_type) ?? 0) + i.current_value));

  const performance = held.map((i) => ({ name: i.name, invested: i.invested_capital, value: i.current_value }));

  const today = todayISO();
  const horizon = format(addDays(new Date(), 30), "yyyy-MM-dd");
  const upcomingReceivables = db.incomes
    .map((i) => ({ i, ...incomeSummary(i, db.income_payments) }))
    .filter((x) => x.remaining > 0 && x.i.due_date && x.i.due_date <= horizon)
    .sort((a, b) => (a.i.due_date! < b.i.due_date! ? -1 : 1));
  const pendingLoans = loans.filter((x) => x.outstanding > 0).sort((a, b) => b.overdue - a.overdue);
  const upcomingBills = db.expenses
    .filter((e) => e.is_bill && !e.paid && e.due_date)
    .sort((a, b) => (a.due_date! < b.due_date! ? -1 : 1));
  const recentInvestments = [...db.investments].sort((a, b) => (a.investment_date < b.investment_date ? 1 : -1)).slice(0, 5);

  return {
    cash, incomeReceived, expenses, netCashFlow: incomeReceived - expenses, receivables, outstandingLoans, outstandingDebt,
    invested, portfolio, unrealized, realized, netWorth, monthly,
    byCategory: Array.from(byCategory, ([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
    bySource: Array.from(bySource, ([name, value]) => ({ name, value })),
    allocation: Array.from(allocation, ([name, value]) => ({ name, value })),
    performance, upcomingReceivables, pendingLoans, upcomingBills, recentInvestments,
    recent: ledger.slice(0, 8), today,
  };
}

/** Months between investment date and today → implied CAGR for held assets. */
export function impliedCagr(inv: Investment) {
  const years = Math.max((Date.now() - parseISO(inv.investment_date).getTime()) / (365.25 * 864e5), 1 / 12);
  if (inv.invested_capital <= 0 || inv.current_value <= 0) return 0;
  return (Math.pow(inv.current_value / inv.invested_capital, 1 / years) - 1) * 100;
}

/* --------------------------- pending payments ---------------------------- */

export type AgeBucket = "Not due yet" | "1–30 days late" | "31–60 days late" | "60+ days late";
export const AGE_BUCKETS: AgeBucket[] = ["Not due yet", "1–30 days late", "31–60 days late", "60+ days late"];

export function ageBucket(daysLate: number): AgeBucket {
  if (daysLate <= 0) return "Not due yet";
  if (daysLate <= 30) return "1–30 days late";
  if (daysLate <= 60) return "31–60 days late";
  return "60+ days late";
}

/** Everything a client still owes. "Upcoming / Possible" work is not confirmed, so it is not counted as owed. */
export function pendingPayments(db: DB) {
  return db.incomes
    .map((i) => {
      const s = incomeSummary(i, db.income_payments);
      const late = daysOverdue(i.due_date);
      const fus = db.follow_ups.filter((f) => f.income_id === i.id);
      const last = fus.filter((f) => f.done).sort((a, b) => ((a.done_date ?? "") < (b.done_date ?? "") ? 1 : -1))[0];
      const next = fus.filter((f) => !f.done).sort((a, b) => (a.due_date < b.due_date ? -1 : 1))[0];
      const client = db.contacts.find((c) => c.id === i.client_id);
      return { income: i, client, ...s, daysLate: late, bucket: ageBucket(late), last, next, status: derivedIncomeStatus(i, s.received) };
    })
    .filter((x) => x.remaining > 0 && x.status !== "Upcoming / Possible")
    .sort((a, b) => b.daysLate - a.daysLate || b.remaining - a.remaining);
}

/* ------------------------------ follow-ups ------------------------------- */

export type FollowUpState = "overdue" | "today" | "upcoming" | "done";

export function followUpState(f: { due_date: string; done: boolean }, today = todayISO()): FollowUpState {
  if (f.done) return "done";
  if (f.due_date < today) return "overdue";
  if (f.due_date === today) return "today";
  return "upcoming";
}

export const LEAD_OPEN_STAGES = ["New", "Contacted", "Proposal Sent", "Negotiation"] as const;


/* ------------------------------ savings goals ---------------------------- */

export interface GoalSummary {
  saved: number;
  remaining: number;
  pct: number;
  daysLeft: number;
  monthsLeft: number;
  /** what to put aside each month to reach the target on time (0 when already reached) */
  monthly: number;
  reached: boolean;
  overdue: boolean;
}

export function goalSummary(goal: Goal, transfers: Transfer[], today: string): GoalSummary {
  const saved = transfers.filter((t) => t.goal_id === goal.id).reduce((s, t) => s + t.amount, 0);
  const remaining = Math.max(goal.target_amount - saved, 0);
  const daysLeft = differenceInCalendarDays(parseISO(goal.target_date), parseISO(today));
  const monthsLeft = daysLeft > 0 ? Math.max(1, Math.ceil(daysLeft / 30.4375)) : 0;
  const reached = remaining <= 0;
  return {
    saved, remaining, daysLeft, monthsLeft, reached,
    pct: goal.target_amount > 0 ? Math.min((saved / goal.target_amount) * 100, 100) : 0,
    monthly: reached ? 0 : monthsLeft > 0 ? Math.ceil(remaining / monthsLeft) : remaining,
    overdue: !reached && daysLeft < 0,
  };
}
