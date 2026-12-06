export type ID = string;

export const INCOME_TYPES = [
  "Project Installment",
  "Final Milestone",
  "Monthly Retainer",
  "Hourly Gig",
  "Passive / Royalty",
  "Other",
] as const;
export type IncomeType = (typeof INCOME_TYPES)[number];

export const PAYMENT_STATUSES = [
  "Fully Paid",
  "Partial / Advance",
  "Upcoming / Possible",
  "Fully Unpaid",
  "Pending Clearance",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const EXPENSE_CATEGORIES = [
  "Food & Dining",
  "Travel",
  "Fuel",
  "Education",
  "Software & Tools",
  "Utilities & Bills",
  "Personal & Living",
  "Family Support",
  "Taxes",
  "Donation",
  "Interest & Fees",
  "Miscellaneous",
] as const;

export const PAYMENT_METHODS = ["UPI", "Bank Transfer", "Cash", "Card", "Cheque", "Other"] as const;

export const LOAN_STATUSES = ["Pending", "Partially Repaid", "Fully Settled"] as const;
export type LoanStatus = (typeof LOAN_STATUSES)[number];

export const ASSET_TYPES = [
  "Index Fund (Nifty 50 / S&P)",
  "Mutual Fund",
  "Direct Stocks",
  "Emergency Fund",
  "Fixed Deposit",
  "Gold",
  "Crypto",
] as const;
export type AssetType = (typeof ASSET_TYPES)[number];

export const ACCOUNT_KINDS = ["Bank Account", "Cash Wallet", "UPI Account", "Other"] as const;
export type AccountKind = (typeof ACCOUNT_KINDS)[number];

export const TXN_TYPES = [
  "Income",
  "Expense",
  "Loan Disbursement",
  "Loan Repayment",
  "Investment Purchase",
  "Investment Sale",
  "Loan Inflow",
  "Debt Repayment",
  "Account Transfer",
  "Other Money Received",
] as const;
export type TxnType = (typeof TXN_TYPES)[number];

export const ROLES = ["Owner", "Admin", "Editor", "Viewer"] as const;
export type Role = (typeof ROLES)[number];

export interface Account {
  id: ID;
  name: string;
  kind: AccountKind;
  opening_balance: number;
  notes?: string;
}

export interface Contact {
  id: ID;
  name: string;
  kind: "Client" | "Borrower" | "Vendor" | "Other";
  phone?: string;
  email?: string;
  notes?: string;
}

export interface Category {
  id: ID;
  name: string;
  kind: "Expense" | "Income";
  color: string;
}

export interface Income {
  id: ID;
  client_id: ID | null;
  project_name: string;
  income_type: IncomeType;
  agreed_value: number;
  due_date: string | null;
  status: PaymentStatus;
  notes?: string;
}

export interface IncomePayment {
  id: ID;
  income_id: ID;
  payment_date: string;
  amount: number;
  method: string;
  account_id: ID | null;
  reference?: string;
}

export interface Expense {
  id: ID;
  expense_date: string;
  category: string;
  amount: number;
  method: string;
  account_id: ID | null;
  vendor?: string;
  reference?: string;
  notes?: string;
  receipt_url?: string;
  is_bill?: boolean;
  due_date?: string | null;
  paid?: boolean;
}

export interface Loan {
  id: ID;
  borrower_name: string;
  contact_number?: string;
  loan_date: string;
  amount: number;
  expected_date: string | null;
  interest_rate: number;
  purpose?: string;
  status: LoanStatus;
  account_id: ID | null;
}

export interface LoanRepayment {
  id: ID;
  loan_id: ID;
  payment_date: string;
  amount: number;
  method: string;
  account_id: ID | null;
  reference?: string;
}

export interface Investment {
  id: ID;
  name: string;
  asset_type: AssetType;
  investment_date: string;
  invested_capital: number;
  units: number;
  purchase_price: number;
  target_cagr: number;
  current_price: number;
  current_value: number;
  notes?: string;
  account_id: ID | null;
  sold: boolean;
  sale_date?: string | null;
  sale_proceeds?: number;
}

export interface Valuation {
  id: ID;
  investment_id: ID;
  valuation_date: string;
  price: number;
  value: number;
}

export const GIFT_KINDS = ["Gift", "Refund", "Reimbursement", "Other"] as const;
export type GiftKind = (typeof GIFT_KINDS)[number];

/** Money that came in but is not income and is not owed back: a gift, a refund, someone covering a cost. */
export interface Gift {
  id: ID;
  received_date: string;
  amount: number;
  account_id: ID;
  kind: GiftKind;
  from_name?: string;
  notes?: string;
}

export interface Transfer {
  id: ID;
  txn_date: string;
  from_account_id: ID;
  to_account_id: ID;
  amount: number;
  notes?: string;
  /** set when the transfer is a deposit into a savings goal */
  goal_id?: ID | null;
}

/** Money you borrowed and must pay back (a friend, a bank loan, an EMI). Remaining balance is derived from payments. */
export interface Payable {
  id: ID;
  lender_name: string;
  /** total amount borrowed */
  principal: number;
  interest_rate: number;
  start_date: string;
  /** target payoff date */
  due_date: string | null;
  /** optional fixed monthly instalment */
  emi?: number | null;
  /** set when the borrowed money was credited to one of your accounts (logged as a Loan Inflow) */
  credited_account_id: ID | null;
  notes?: string;
}

/** One repayment. `amount` is the total paid out of the account; `interest_portion` is the part that is interest. */
export interface PayablePayment {
  id: ID;
  payable_id: ID;
  payment_date: string;
  account_id: ID;
  amount: number;
  interest_portion: number;
  notes?: string;
  /** the Expense row ("Interest & Fees") created for the interest portion */
  interest_expense_id?: ID | null;
}

/** A sinking fund. The saved amount is never typed: it is the sum of transfers tagged with this goal. */
export interface Goal {
  id: ID;
  name: string;
  target_amount: number;
  target_date: string;
  /** the account the money is moved into */
  account_id: ID;
  icon?: string;
  notes?: string;
  purchased?: boolean;
  purchase_date?: string | null;
  purchase_amount?: number | null;
  /** the Expense row created when the goal was spent */
  expense_id?: ID | null;
}

export interface AppUser {
  id: ID;
  name: string;
  email: string;
  role: Role;
  active: boolean;
}

export interface Settings {
  id: ID;
  currency: string;
  financial_year_start_month: number;
  display_name: string;
}

export const LEAD_STAGES = ["New", "Contacted", "Proposal Sent", "Negotiation", "Won", "Lost"] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];

export const LEAD_SOURCES = ["Referral", "LinkedIn", "Instagram", "Website", "Cold outreach", "Repeat client", "Other"] as const;
export const FOLLOW_UP_CHANNELS = ["Call", "WhatsApp", "Email", "Meeting", "Other"] as const;
export type FollowUpChannel = (typeof FOLLOW_UP_CHANNELS)[number];

export interface Lead {
  id: ID;
  name: string;
  company?: string;
  phone?: string;
  email?: string;
  source: string;
  interest: string;          // what they want, e.g. "Mobile app redesign"
  expected_value: number;
  stage: LeadStage;
  created_date: string;
  lost_reason?: string;
  notes?: string;
  converted_client_id?: ID | null;
}

/** One reminder to contact someone. It is about either a lead or an unpaid income record. */
export interface FollowUp {
  id: ID;
  lead_id: ID | null;
  income_id: ID | null;
  due_date: string;
  channel: FollowUpChannel;
  note: string;
  done: boolean;
  done_date?: string | null;
  outcome?: string;
}

export interface DB {
  leads: Lead[];
  follow_ups: FollowUp[];
  accounts: Account[];
  contacts: Contact[];
  categories: Category[];
  incomes: Income[];
  income_payments: IncomePayment[];
  expenses: Expense[];
  loans: Loan[];
  loan_repayments: LoanRepayment[];
  investments: Investment[];
  valuations: Valuation[];
  transfers: Transfer[];
  gifts: Gift[];
  goals: Goal[];
  payables: Payable[];
  payable_payments: PayablePayment[];
  app_users: AppUser[];
  settings: Settings[];
}

export type TableName = keyof DB;

export interface LedgerRow {
  key: string;
  date: string;
  type: TxnType;
  description: string;
  account_id: ID | null;
  to_account_id?: ID | null;
  /** positive = money in, negative = money out, 0 for transfers shown separately */
  signed: number;
  amount: number;
  reference?: string;
  source: string;
}
