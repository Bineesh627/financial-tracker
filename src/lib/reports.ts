import { format, parseISO } from "date-fns";
import type { DB } from "./types";
import { accountBalances, buildLedger, incomeSummary, investmentSummary, loanSummary, impliedCagr, payableSummary } from "./calc";
import { daysOverdue, todayISO } from "./format";
import type { ExportTable } from "./export";

export const REPORTS = [
  { id: "monthly", label: "Monthly Financial Report", control: "month" },
  { id: "yearly", label: "Yearly Financial Report", control: "year" },
  { id: "income", label: "Income Report", control: "range" },
  { id: "expense", label: "Expense Report", control: "range" },
  { id: "category", label: "Category-wise Spending", control: "range" },
  { id: "client", label: "Client-wise Revenue", control: "none" },
  { id: "receivables", label: "Outstanding Receivables", control: "none" },
  { id: "loans", label: "Receivable Report", control: "none" },
  { id: "payables", label: "Debts & Payables", control: "none" },
  { id: "investments", label: "Investment Performance", control: "none" },
  { id: "cashflow", label: "Cash Flow Statement", control: "range" },
  { id: "networth", label: "Net Worth Report", control: "none" },
] as const;
export type ReportId = (typeof REPORTS)[number]["id"];

export interface Params { from: string; to: string; month: string; year: string }
export interface Report extends ExportTable { footer?: (string | number)[]; moneyCols: number[] }

const inR = (d: string, p: Params) => (!p.from || d >= p.from) && (!p.to || d <= p.to);
const sum = (n: number[]) => n.reduce((s, v) => s + v, 0);
const round = (n: number) => Math.round(n * 100) / 100;

export function buildReport(id: ReportId, db: DB, p: Params): Report {
  const ledger = buildLedger(db);
  const acc = (x: string | null) => db.accounts.find((a) => a.id === x)?.name ?? "";
  const client = (cid: string | null) => db.contacts.find((c) => c.id === cid)?.name ?? "No client";
  const flow = (type: string, from: string, to: string) =>
    sum(ledger.filter((r) => r.type === type && r.date >= from && r.date <= to).map((r) => r.amount));

  switch (id) {
    case "monthly": {
      const from = `${p.month}-01`, to = `${p.month}-31`;
      const inc = flow("Income", from, to), exp = flow("Expense", from, to);
      const rows: (string | number)[][] = [
        ["Income received", inc], ["Expenses", exp], ["Net cash flow", inc - exp],
        ["Savings rate %", inc ? round(((inc - exp) / inc) * 100) : 0],
        ["Loans given", flow("Loan Disbursement", from, to)], ["Loan repayments received", flow("Loan Repayment", from, to)],
        ["Money borrowed (not income)", flow("Loan Inflow", from, to)], ["Debt repaid, principal (not an expense)", flow("Debt Repayment", from, to)],
        ["Investments bought", flow("Investment Purchase", from, to)], ["Investments sold", flow("Investment Sale", from, to)],
        ["Other money received: gifts, refunds (not income)", flow("Other Money Received", from, to)],
        ["Account transfers (not income or expense)", flow("Account Transfer", from, to)],
      ];
      return { title: `Monthly financial report ${p.month}`, columns: ["Line", "Amount (₹)"], rows, moneyCols: [1] };
    }
    case "yearly": {
      const rows = Array.from({ length: 12 }, (_, i) => {
        const m = String(i + 1).padStart(2, "0");
        const inc = flow("Income", `${p.year}-${m}-01`, `${p.year}-${m}-31`), exp = flow("Expense", `${p.year}-${m}-01`, `${p.year}-${m}-31`);
        return [format(parseISO(`${p.year}-${m}-01`), "MMMM"), inc, exp, inc - exp, inc ? round(((inc - exp) / inc) * 100) : 0] as (string | number)[];
      });
      const ti = sum(rows.map((r) => r[1] as number)), te = sum(rows.map((r) => r[2] as number));
      return { title: `Yearly financial report ${p.year}`, columns: ["Month", "Income", "Expenses", "Net cash flow", "Savings rate %"], rows, footer: ["Total", ti, te, ti - te, ti ? round(((ti - te) / ti) * 100) : 0], moneyCols: [1, 2, 3] };
    }
    case "income": {
      const rows = db.income_payments.filter((x) => inR(x.payment_date, p)).sort((a, b) => (a.payment_date < b.payment_date ? 1 : -1)).map((x) => {
        const inc = db.incomes.find((i) => i.id === x.income_id);
        return [x.payment_date, inc?.project_name ?? "", client(inc?.client_id ?? null), inc?.income_type ?? "", x.amount, x.method, acc(x.account_id), x.reference ?? ""];
      });
      return { title: "Income report", columns: ["Date", "Project", "Client", "Type", "Amount", "Method", "Account", "Reference"], rows, footer: ["Total", "", "", "", sum(rows.map((r) => r[4] as number)), "", "", ""], moneyCols: [4] };
    }
    case "expense": {
      const rows = db.expenses.filter((e) => !(e.is_bill && !e.paid) && inR(e.expense_date, p)).sort((a, b) => (a.expense_date < b.expense_date ? 1 : -1))
        .map((e) => [e.expense_date, e.category, e.vendor ?? "", e.amount, e.method, acc(e.account_id), e.reference ?? ""]);
      return { title: "Expense report", columns: ["Date", "Category", "Vendor", "Amount", "Method", "Account", "Reference"], rows, footer: ["Total", "", "", sum(rows.map((r) => r[3] as number)), "", "", ""], moneyCols: [3] };
    }
    case "category": {
      const by = new Map<string, { n: number; t: number }>();
      db.expenses.filter((e) => !(e.is_bill && !e.paid) && inR(e.expense_date, p)).forEach((e) => {
        const c = by.get(e.category) ?? { n: 0, t: 0 }; by.set(e.category, { n: c.n + 1, t: c.t + e.amount });
      });
      const total = sum(Array.from(by.values()).map((v) => v.t)) || 1;
      const rows = Array.from(by, ([k, v]) => [k, v.n, v.t, round((v.t / total) * 100)] as (string | number)[]).sort((a, b) => (b[2] as number) - (a[2] as number));
      return { title: "Category-wise spending", columns: ["Category", "Expenses", "Total", "Share %"], rows, footer: ["Total", sum(rows.map((r) => r[1] as number)), sum(rows.map((r) => r[2] as number)), 100], moneyCols: [2] };
    }
    case "client": {
      const rows = db.contacts.filter((c) => c.kind === "Client").map((c) => {
        const incs = db.incomes.filter((i) => i.client_id === c.id);
        const agreed = sum(incs.map((i) => i.agreed_value));
        const got = sum(incs.map((i) => incomeSummary(i, db.income_payments).received));
        return [c.name, incs.length, agreed, got, Math.max(agreed - got, 0)] as (string | number)[];
      }).sort((a, b) => (b[3] as number) - (a[3] as number));
      return { title: "Client-wise revenue", columns: ["Client", "Projects", "Agreed", "Received", "Outstanding"], rows, footer: ["Total", sum(rows.map((r) => r[1] as number)), sum(rows.map((r) => r[2] as number)), sum(rows.map((r) => r[3] as number)), sum(rows.map((r) => r[4] as number))], moneyCols: [2, 3, 4] };
    }
    case "receivables": {
      const rows = db.incomes.map((i) => ({ i, ...incomeSummary(i, db.income_payments) })).filter((x) => x.remaining > 0)
        .sort((a, b) => ((a.i.due_date ?? "9") < (b.i.due_date ?? "9") ? -1 : 1))
        .map((x) => [client(x.i.client_id), x.i.project_name, x.i.due_date ?? "", x.i.agreed_value, x.received, x.remaining, daysOverdue(x.i.due_date), x.i.status] as (string | number)[]);
      return { title: "Outstanding receivables", columns: ["Client", "Project", "Due date", "Agreed", "Received", "Remaining", "Days overdue", "Status"], rows, footer: ["Total", "", "", sum(rows.map((r) => r[3] as number)), sum(rows.map((r) => r[4] as number)), sum(rows.map((r) => r[5] as number)), "", ""], moneyCols: [3, 4, 5] };
    }
    case "loans": {
      const rows = db.loans.map((l) => ({ l, ...loanSummary(l, db.loan_repayments) })).map((x) =>
        [x.l.borrower_name, x.l.loan_date, x.principal, x.repaid, x.outstanding, x.l.interest_rate, x.l.expected_date ?? "", x.overdue, x.status] as (string | number)[]);
      return { title: "Receivable report", columns: ["Borrower", "Loan date", "Principal", "Repaid", "Outstanding", "Interest %", "Expected by", "Overdue days", "Status"], rows, footer: ["Total", "", sum(rows.map((r) => r[2] as number)), sum(rows.map((r) => r[3] as number)), sum(rows.map((r) => r[4] as number)), "", "", "", ""], moneyCols: [2, 3, 4] };
    }
    case "payables": {
      const rows = db.payables.map((p) => ({ p, ...payableSummary(p, db.payable_payments) })).map((x) =>
        [x.p.lender_name, x.p.start_date, x.p.principal, x.principalPaid, x.remaining, x.interestPaid, x.p.interest_rate, x.p.emi ?? "", x.p.due_date ?? "", x.cleared ? "Cleared" : x.overdue ? "Overdue" : "Active"] as (string | number)[]);
      return { title: "Debts & payables report", columns: ["Lender", "Start date", "Borrowed", "Principal paid", "Remaining", "Interest paid", "Interest %", "EMI", "Target payoff", "Status"], rows,
        footer: ["Total", "", sum(rows.map((r) => r[2] as number)), sum(rows.map((r) => r[3] as number)), sum(rows.map((r) => r[4] as number)), sum(rows.map((r) => r[5] as number)), "", "", "", ""], moneyCols: [2, 3, 4, 5] };
    }
    case "investments": {
      const rows = db.investments.map((i) => {
        const s = investmentSummary(i);
        return [i.name, i.asset_type, i.sold ? "Sold" : "Held", i.invested_capital, i.sold ? i.sale_proceeds ?? 0 : i.current_value, round(s.unrealized), round(s.realized), round(s.gainPct), i.target_cagr, i.sold ? "" : round(impliedCagr(i))] as (string | number)[];
      });
      return { title: "Investment performance", columns: ["Asset", "Type", "Status", "Invested", "Value / proceeds", "Unrealized gain", "Realized gain", "Gain %", "Target CAGR %", "Actual CAGR %"], rows,
        footer: ["Total", "", "", sum(rows.map((r) => r[3] as number)), sum(rows.map((r) => r[4] as number)), sum(rows.map((r) => r[5] as number)), sum(rows.map((r) => r[6] as number)), "", "", ""], moneyCols: [3, 4, 5, 6] };
    }
    case "cashflow": {
      const from = p.from || "0000-01-01", to = p.to || "9999-12-31";
      const before = ledger.filter((r) => r.date < from && r.type !== "Account Transfer");
      const opening = sum(db.accounts.map((a) => a.opening_balance)) + sum(before.map((r) => r.signed));
      const inc = flow("Income", from, to), exp = flow("Expense", from, to);
      const lent = flow("Loan Disbursement", from, to), rep = flow("Loan Repayment", from, to);
      const buy = flow("Investment Purchase", from, to), sell = flow("Investment Sale", from, to);
      const borrowed = flow("Loan Inflow", from, to), repaid = flow("Debt Repayment", from, to), gifts = flow("Other Money Received", from, to);
      const operating = inc - exp, lending = rep - lent, investing = sell - buy, financing = borrowed - repaid + gifts;
      const rows: (string | number)[][] = [
        ["Opening cash", opening],
        ["Income received", inc], ["Expenses paid", -exp], ["Net operating cash flow", operating],
        ["Loans given", -lent], ["Loan repayments received", rep], ["Net lending cash flow", lending],
        ["Investments bought", -buy], ["Investments sold", sell], ["Net investing cash flow", investing],
        ["Money borrowed", borrowed], ["Debt repaid (principal)", -repaid], ["Gifts, refunds and other receipts", gifts], ["Net financing cash flow", financing],
        ["Net change in cash", operating + lending + investing + financing], ["Closing cash", opening + operating + lending + investing + financing],
      ];
      return { title: "Cash flow statement", columns: ["Line", "Amount (₹)"], rows, moneyCols: [1] };
    }
    case "networth": {
      const bal = accountBalances(db, ledger);
      const rows: (string | number)[][] = [];
      db.accounts.forEach((a) => rows.push(["Cash & bank", a.name, round(bal.get(a.id) ?? 0)]));
      db.investments.filter((i) => !i.sold).forEach((i) => rows.push(["Investments", `${i.name} (${i.asset_type})`, i.current_value]));
      db.loans.map((l) => ({ l, ...loanSummary(l, db.loan_repayments) })).filter((x) => x.outstanding > 0).forEach((x) => rows.push(["Loans owed to you", x.l.borrower_name, x.outstanding]));
      db.payables.map((p) => ({ p, ...payableSummary(p, db.payable_payments) })).filter((x) => x.remaining > 0).forEach((x) => rows.push(["Debts you owe", x.p.lender_name, -x.remaining]));
      const total = sum(rows.map((r) => r[2] as number));
      return { title: `Net worth report ${todayISO()}`, columns: ["Group", "Item", "Value"], rows, footer: ["Net worth", "Receivables excluded until paid", total], moneyCols: [2] };
    }
  }
}
