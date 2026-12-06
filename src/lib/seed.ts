import { addDays, format, subDays } from "date-fns";
import { EXPENSE_CATEGORIES, type DB, type Investment } from "./types";

const d = (offset: number) => format(addDays(new Date(), offset), "yyyy-MM-dd");
const ago = (n: number) => format(subDays(new Date(), n), "yyyy-MM-dd");

const COLORS = ["#8B7CFF", "#3DE0C5", "#FFB547", "#FF6B81", "#5BC0FF", "#C792EA", "#7EE787", "#FF9E64", "#9AA5FF", "#F78FB3", "#6EE7B7"];

export function seedDB(): DB {
  const bank = "acc-bank", upi = "acc-upi", cash = "acc-cash", fd = "acc-sav";
  return {
    gifts: [],
    accounts: [
      { id: bank, name: "HDFC Salary Account", kind: "Bank Account", opening_balance: 380000 },
      { id: fd, name: "SBI Savings", kind: "Bank Account", opening_balance: 200000 },
      { id: upi, name: "Google Pay UPI", kind: "UPI Account", opening_balance: 6500 },
      { id: cash, name: "Cash Wallet", kind: "Cash Wallet", opening_balance: 4000 },
    ],
    contacts: [
      { id: "c1", name: "Nimbus Labs", kind: "Client", phone: "+91 98765 43210", email: "accounts@nimbuslabs.in" },
      { id: "c2", name: "Kerala Spice Co.", kind: "Client", phone: "+91 90000 11122", email: "pay@keralaspice.in" },
      { id: "c3", name: "Arvind Menon", kind: "Borrower", phone: "+91 99467 22001" },
      { id: "c4", name: "Priya Nair", kind: "Borrower", phone: "+91 98950 77881" },
      { id: "c5", name: "Atlas Hosting", kind: "Vendor" },
    ],
    categories: [
      ...EXPENSE_CATEGORIES.map((n, i) => ({ id: `cat-${i}`, name: n, kind: "Expense" as const, color: COLORS[i % COLORS.length] })),
    ],
    incomes: [
      { id: "i1", client_id: "c1", project_name: "Mobile app redesign", income_type: "Project Installment", agreed_value: 240000, due_date: d(9), status: "Partial / Advance", notes: "3 milestones" },
      { id: "i2", client_id: "c2", project_name: "Storefront build", income_type: "Final Milestone", agreed_value: 120000, due_date: d(21), status: "Fully Unpaid" },
      { id: "i3", client_id: "c1", project_name: "Support retainer", income_type: "Monthly Retainer", agreed_value: 45000, due_date: ago(3), status: "Fully Paid" },
      { id: "i4", client_id: null, project_name: "Course royalties", income_type: "Passive / Royalty", agreed_value: 18000, due_date: d(40), status: "Upcoming / Possible" },
      { id: "i5", client_id: "c2", project_name: "SEO audit gig", income_type: "Hourly Gig", agreed_value: 30000, due_date: ago(10), status: "Pending Clearance" },
    ],
    income_payments: [
      { id: "p1", income_id: "i1", payment_date: ago(40), amount: 80000, method: "Bank Transfer", account_id: bank, reference: "NEFT-48211" },
      { id: "p2", income_id: "i1", payment_date: ago(12), amount: 80000, method: "UPI", account_id: upi, reference: "UPI-99120" },
      { id: "p3", income_id: "i3", payment_date: ago(3), amount: 45000, method: "Bank Transfer", account_id: bank, reference: "NEFT-50233" },
      { id: "p4", income_id: "i3", payment_date: ago(33), amount: 45000, method: "Bank Transfer", account_id: bank, reference: "NEFT-47002" },
      { id: "p5", income_id: "i5", payment_date: ago(70), amount: 12000, method: "UPI", account_id: upi },
    ],
    expenses: [
      { id: "e1", expense_date: ago(2), category: "Food & Dining", amount: 640, method: "UPI", account_id: upi, vendor: "Swiggy" },
      { id: "e12", expense_date: ago(35), category: "Interest & Fees", amount: 4750, method: "Bank Transfer", account_id: bank, vendor: "HDFC Car Loan", notes: "Interest on HDFC Car Loan" },
      { id: "e13", expense_date: ago(5), category: "Interest & Fees", amount: 4689, method: "Bank Transfer", account_id: bank, vendor: "HDFC Car Loan", notes: "Interest on HDFC Car Loan" },
      { id: "e2", expense_date: ago(4), category: "Fuel", amount: 1800, method: "UPI", account_id: upi, vendor: "HP Petrol Pump" },
      { id: "e3", expense_date: ago(6), category: "Software & Tools", amount: 2499, method: "Card", account_id: bank, vendor: "Figma" },
      { id: "e4", expense_date: ago(8), category: "Utilities & Bills", amount: 1350, method: "UPI", account_id: upi, vendor: "KSEB" },
      { id: "e5", expense_date: ago(11), category: "Family Support", amount: 15000, method: "Bank Transfer", account_id: bank, vendor: "Home" },
      { id: "e6", expense_date: ago(15), category: "Education", amount: 6999, method: "Card", account_id: bank, vendor: "Udemy / Coursera" },
      { id: "e7", expense_date: ago(21), category: "Travel", amount: 5400, method: "UPI", account_id: upi, vendor: "IRCTC" },
      { id: "e8", expense_date: ago(34), category: "Taxes", amount: 12000, method: "Bank Transfer", account_id: bank, vendor: "Advance tax" },
      { id: "e9", expense_date: ago(50), category: "Personal & Living", amount: 9800, method: "UPI", account_id: upi, vendor: "Rent share" },
      { id: "e10", expense_date: ago(62), category: "Donation", amount: 2000, method: "Cash", account_id: cash, vendor: "Temple trust" },
      { id: "e11", expense_date: d(5), category: "Utilities & Bills", amount: 999, method: "UPI", account_id: upi, vendor: "Broadband", is_bill: true, due_date: d(5), paid: false },
      { id: "e12", expense_date: d(12), category: "Software & Tools", amount: 1750, method: "Card", account_id: bank, vendor: "Atlas Hosting", is_bill: true, due_date: d(12), paid: false },
    ],
    loans: [
      { id: "l1", borrower_name: "Arvind Menon", contact_number: "+91 99467 22001", loan_date: ago(90), amount: 50000, expected_date: ago(20), interest_rate: 0, purpose: "Medical expenses", status: "Partially Repaid", account_id: bank },
      { id: "l2", borrower_name: "Priya Nair", contact_number: "+91 98950 77881", loan_date: ago(30), amount: 20000, expected_date: d(30), interest_rate: 6, purpose: "Course fees", status: "Pending", account_id: upi },
      { id: "l3", borrower_name: "Ramesh K", contact_number: "", loan_date: ago(150), amount: 10000, expected_date: ago(60), interest_rate: 0, purpose: "Short-term", status: "Fully Settled", account_id: cash },
    ],
    loan_repayments: [
      { id: "r1", loan_id: "l1", payment_date: ago(45), amount: 15000, method: "UPI", account_id: upi },
      { id: "r2", loan_id: "l3", payment_date: ago(70), amount: 10000, method: "Cash", account_id: cash },
    ],
    investments: [
      { id: "v1", name: "UTI Nifty 50 Index Fund", asset_type: "Index Fund (Nifty 50 / S&P)", investment_date: ago(400), invested_capital: 120000, units: 820.5, purchase_price: 146.25, target_cagr: 12, current_price: 168.4, current_value: 138160, account_id: bank },
      { id: "v2", name: "Parag Parikh Flexi Cap", asset_type: "Mutual Fund", investment_date: ago(260), invested_capital: 60000, units: 760, purchase_price: 78.9, target_cagr: 14, current_price: 86.2, current_value: 65512, account_id: bank },
      { id: "v3", name: "Emergency Reserve", asset_type: "Emergency Fund", investment_date: ago(300), invested_capital: 50000, units: 1, purchase_price: 50000, target_cagr: 4, current_price: 51800, current_value: 51800, account_id: fd },
      { id: "v4", name: "SBI Fixed Deposit", asset_type: "Fixed Deposit", investment_date: ago(200), invested_capital: 100000, units: 1, purchase_price: 100000, target_cagr: 7, current_price: 103900, current_value: 103900, account_id: fd },
      { id: "v5", name: "Sovereign Gold", asset_type: "Gold", investment_date: ago(180), invested_capital: 30000, units: 4, purchase_price: 7500, target_cagr: 8, current_price: 8900, current_value: 35600, account_id: bank },
      { id: "v6", name: "Bitcoin", asset_type: "Crypto", investment_date: ago(120), invested_capital: 15000, units: 0.002, purchase_price: 7500000, target_cagr: 20, current_price: 7100000, current_value: 14200, account_id: upi },
      { id: "v7", name: "Infosys", asset_type: "Direct Stocks", investment_date: ago(330), invested_capital: 25000, units: 15, purchase_price: 1666.67, target_cagr: 12, current_price: 1900, current_value: 28500, account_id: bank, sold: true, sale_date: ago(40), sale_proceeds: 28500 },
    ].map((i): Investment => ({ sold: false, ...(i as Omit<Investment, "sold"> & Partial<Investment>) })),
    valuations: [
      { id: "va1", investment_id: "v1", valuation_date: ago(90), price: 156, value: 127998 },
      { id: "va2", investment_id: "v1", valuation_date: ago(30), price: 163.2, value: 133906 },
      { id: "va3", investment_id: "v1", valuation_date: ago(0), price: 168.4, value: 138160 },
      { id: "va4", investment_id: "v2", valuation_date: ago(60), price: 82.1, value: 62396 },
      { id: "va5", investment_id: "v2", valuation_date: ago(0), price: 86.2, value: 65512 },
    ],
    transfers: [
      { id: "t1", txn_date: ago(14), from_account_id: bank, to_account_id: upi, amount: 10000, notes: "Top up UPI wallet" },
      { id: "t2", txn_date: ago(40), from_account_id: bank, to_account_id: fd, amount: 40000, notes: "Transfer to New Car", goal_id: "g1" },
      { id: "t3", txn_date: ago(9), from_account_id: bank, to_account_id: fd, amount: 25000, notes: "Transfer to New Car", goal_id: "g1" },
      { id: "t4", txn_date: ago(20), from_account_id: bank, to_account_id: fd, amount: 15000, notes: "Transfer to Goa Trip", goal_id: "g2" },
    ],
    payables: [
      { id: "pb1", lender_name: "Friend - Rahul", principal: 30000, interest_rate: 0, start_date: ago(60), due_date: d(45), emi: null, credited_account_id: bank, notes: "Interest free, pay back when possible" },
      { id: "pb2", lender_name: "HDFC Car Loan", principal: 600000, interest_rate: 9.5, start_date: ago(200), due_date: d(1100), emi: 12500, credited_account_id: null, notes: "Existing loan, not credited to an account here" },
    ],
    payable_payments: [
      { id: "pp1", payable_id: "pb1", payment_date: ago(30), account_id: bank, amount: 10000, interest_portion: 0, notes: "First part" },
      { id: "pp2", payable_id: "pb2", payment_date: ago(35), account_id: bank, amount: 12500, interest_portion: 4750, notes: "EMI", interest_expense_id: "e12" },
      { id: "pp3", payable_id: "pb2", payment_date: ago(5), account_id: bank, amount: 12500, interest_portion: 4689, notes: "EMI", interest_expense_id: "e13" },
    ],
    goals: [
      { id: "g1", name: "New Car", icon: "🚗", target_amount: 300000, target_date: d(300), account_id: fd, notes: "Down payment fund" },
      { id: "g2", name: "Goa Trip", icon: "🏖️", target_amount: 40000, target_date: d(75), account_id: fd },
    ],
    leads: [
      { id: "ld1", name: "Meera Iyer", company: "Brightwave Studio", phone: "+91 98470 11223", email: "meera@brightwave.in", source: "Referral", interest: "Brand website", expected_value: 150000, stage: "Proposal Sent", created_date: ago(12), notes: "Wants a decision by month end" },
      { id: "ld2", name: "Faisal Rahman", company: "FreshCart", phone: "+91 97460 55432", source: "LinkedIn", interest: "Grocery app MVP", expected_value: 320000, stage: "Negotiation", created_date: ago(25), notes: "Asked for a 10% discount" },
      { id: "ld3", name: "Anjali Das", company: "Studio Das", phone: "+91 90610 77654", source: "Instagram", interest: "Logo and social kit", expected_value: 40000, stage: "New", created_date: ago(2) },
      { id: "ld4", name: "Rohit Varma", company: "Varma Textiles", phone: "+91 94470 88123", source: "Cold outreach", interest: "Online store", expected_value: 95000, stage: "Contacted", created_date: ago(8) },
      { id: "ld5", name: "Sana Khan", company: "Peak Fitness", phone: "+91 98950 12345", source: "Website", interest: "Booking app", expected_value: 180000, stage: "Lost", created_date: ago(45), lost_reason: "Went with a cheaper agency" },
    ],
    follow_ups: [
      { id: "f1", lead_id: "ld1", income_id: null, due_date: d(0), channel: "WhatsApp", note: "Check if proposal was reviewed", done: false },
      { id: "f2", lead_id: "ld2", income_id: null, due_date: ago(2), channel: "Call", note: "Reply on discount request", done: false },
      { id: "f3", lead_id: "ld4", income_id: null, due_date: d(3), channel: "Email", note: "Send portfolio and rates", done: false },
      { id: "f4", lead_id: null, income_id: "i1", due_date: d(1), channel: "WhatsApp", note: "Remind about the third instalment", done: false },
      { id: "f5", lead_id: null, income_id: "i5", due_date: ago(5), channel: "Call", note: "Balance is overdue, ask for a date", done: false },
      { id: "f6", lead_id: "ld1", income_id: null, due_date: ago(6), channel: "Call", note: "Intro call", done: true, done_date: ago(6), outcome: "Liked the portfolio, asked for a proposal" },
      { id: "f7", lead_id: null, income_id: "i5", due_date: ago(14), channel: "Email", note: "First reminder", done: true, done_date: ago(14), outcome: "Promised to pay within a week" },
    ],
    app_users: [
      { id: "u1", name: "You", email: "owner@example.com", role: "Owner", active: true },
      { id: "u2", name: "Accountant", email: "ca@example.com", role: "Viewer", active: true },
    ],
    settings: [{ id: "s1", currency: "INR", financial_year_start_month: 4, display_name: "My Finances" }],
  };
}

export const emptyDB = (): DB => ({
  leads: [], follow_ups: [],
  accounts: [], contacts: [], categories: [], incomes: [], income_payments: [], expenses: [], loans: [],
  loan_repayments: [], investments: [], valuations: [], transfers: [], gifts: [], goals: [], payables: [], payable_payments: [], app_users: [], settings: [],
});
