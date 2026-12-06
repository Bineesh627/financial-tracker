-- Ledgerly: personal finance & wealth schema
-- Run in the Supabase SQL editor (or `supabase db push`).

create extension if not exists "pgcrypto";

/* ----------------------------------------------------------------- enums */
create type account_kind   as enum ('Bank Account','Cash Wallet','UPI Account','Other');
create type contact_kind   as enum ('Client','Borrower','Vendor','Other');
create type income_type    as enum ('Project Installment','Final Milestone','Monthly Retainer','Hourly Gig','Passive / Royalty','Other');
create type payment_status as enum ('Fully Paid','Partial / Advance','Upcoming / Possible','Fully Unpaid','Pending Clearance');
create type loan_status    as enum ('Pending','Partially Repaid','Fully Settled');
create type asset_type     as enum ('Index Fund (Nifty 50 / S&P)','Mutual Fund','Direct Stocks','Emergency Fund','Fixed Deposit','Gold','Crypto');
create type app_role       as enum ('Owner','Admin','Editor','Viewer');

/* ---------------------------------------------------------------- tables */
create table accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind account_kind not null default 'Bank Account',
  opening_balance numeric(14,2) not null default 0,
  notes text,
  created_at timestamptz not null default now()
);

create table contacts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind contact_kind not null default 'Client',
  phone text, email text, notes text,
  created_at timestamptz not null default now()
);

create table categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  kind text not null check (kind in ('Expense','Income')) default 'Expense',
  color text not null default '#8B7CFF'
);

create table incomes (
  id uuid primary key default gen_random_uuid(),
  client_id uuid references contacts(id) on delete set null,
  project_name text not null,
  income_type income_type not null default 'Project Installment',
  agreed_value numeric(14,2) not null check (agreed_value >= 0),
  due_date date,
  status payment_status not null default 'Fully Unpaid',
  notes text,
  created_at timestamptz not null default now()
);

create table income_payments (
  id uuid primary key default gen_random_uuid(),
  income_id uuid not null references incomes(id) on delete cascade,
  payment_date date not null default current_date,
  amount numeric(14,2) not null check (amount > 0),
  method text not null default 'UPI',
  account_id uuid references accounts(id) on delete restrict,
  reference text,
  created_at timestamptz not null default now()
);

create table expenses (
  id uuid primary key default gen_random_uuid(),
  expense_date date not null default current_date,
  category text not null,
  amount numeric(14,2) not null check (amount > 0),
  method text not null default 'UPI',
  account_id uuid references accounts(id) on delete restrict,
  vendor text, reference text, notes text, receipt_url text,
  is_bill boolean not null default false,   -- an upcoming bill/reminder, not yet money out
  due_date date,
  paid boolean not null default true,
  created_at timestamptz not null default now()
);

create table loans (
  id uuid primary key default gen_random_uuid(),
  borrower_name text not null,
  contact_number text,
  loan_date date not null default current_date,
  amount numeric(14,2) not null check (amount > 0),
  expected_date date,
  interest_rate numeric(6,2) not null default 0,
  purpose text,
  status loan_status not null default 'Pending',
  account_id uuid references accounts(id) on delete restrict,
  created_at timestamptz not null default now()
);

create table loan_repayments (
  id uuid primary key default gen_random_uuid(),
  loan_id uuid not null references loans(id) on delete cascade,
  payment_date date not null default current_date,
  amount numeric(14,2) not null check (amount > 0),
  method text not null default 'UPI',
  account_id uuid references accounts(id) on delete restrict,
  reference text,
  created_at timestamptz not null default now()
);

create table investments (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  asset_type asset_type not null,
  investment_date date not null default current_date,
  invested_capital numeric(14,2) not null check (invested_capital >= 0),
  units numeric(18,6) not null default 1,
  purchase_price numeric(18,4) not null default 0,
  target_cagr numeric(6,2) not null default 0,
  current_price numeric(18,4) not null default 0,   -- manual valuation; never auto-fetched
  current_value numeric(14,2) not null default 0,
  notes text,
  account_id uuid references accounts(id) on delete restrict,
  sold boolean not null default false,
  sale_date date,
  sale_proceeds numeric(14,2),
  created_at timestamptz not null default now(),
  check (not sold or (sale_date is not null and sale_proceeds is not null))
);

create table valuations (
  id uuid primary key default gen_random_uuid(),
  investment_id uuid not null references investments(id) on delete cascade,
  valuation_date date not null default current_date,
  price numeric(18,4) not null default 0,
  value numeric(14,2) not null,
  unique (investment_id, valuation_date)
);

create table transfers (
  id uuid primary key default gen_random_uuid(),
  txn_date date not null default current_date,
  from_account_id uuid not null references accounts(id) on delete restrict,
  to_account_id uuid not null references accounts(id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  notes text,
  check (from_account_id <> to_account_id)
);

create table app_users (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  email text not null unique,
  role app_role not null default 'Viewer',
  active boolean not null default true
);

create table settings (
  id uuid primary key default gen_random_uuid(),
  currency text not null default 'INR',
  financial_year_start_month int not null default 4 check (financial_year_start_month between 1 and 12),
  display_name text not null default 'My Finances'
);

create index on income_payments (income_id);
create index on income_payments (payment_date);
create index on expenses (expense_date);
create index on loan_repayments (loan_id);
create index on valuations (investment_id, valuation_date desc);

/* ------------------------------------------------------ guard: loan status
   A loan can only be 'Fully Settled' when nothing is outstanding, and the
   status is always derived from the repayments so it cannot drift. */
create or replace function sync_loan_status() returns trigger language plpgsql as $$
declare lid uuid; principal numeric; repaid numeric;
begin
  lid := coalesce(new.loan_id, old.loan_id);
  select amount into principal from loans where id = lid;
  if principal is null then return null; end if;
  select coalesce(sum(amount),0) into repaid from loan_repayments where loan_id = lid;
  if repaid > principal then raise exception 'Repayments (%) exceed loan principal (%)', repaid, principal; end if;
  update loans set status = case
    when repaid >= principal then 'Fully Settled'::loan_status
    when repaid > 0 then 'Partially Repaid'::loan_status
    else 'Pending'::loan_status end
  where id = lid;
  return null;
end $$;
create trigger trg_loan_status after insert or update or delete on loan_repayments
  for each row execute function sync_loan_status();

/* ---------------------------------------------------- guard: income status */
create or replace function sync_income_status() returns trigger language plpgsql as $$
declare iid uuid; agreed numeric; got numeric;
begin
  iid := coalesce(new.income_id, old.income_id);
  select agreed_value into agreed from incomes where id = iid;
  if agreed is null then return null; end if;
  select coalesce(sum(amount),0) into got from income_payments where income_id = iid;
  update incomes set status = case
    when got >= agreed and agreed > 0 then 'Fully Paid'::payment_status
    when got > 0 then 'Partial / Advance'::payment_status
    else status end
  where id = iid;
  return null;
end $$;
create trigger trg_income_status after insert or update or delete on income_payments
  for each row execute function sync_income_status();

/* ----------------------------------------------------------------- ledger
   One row per real-world money event, derived from its source table.
   Because nothing is copied into a separate ledger table, an event can never
   be counted twice. Transfers are their own type and are excluded from
   income/expense totals. */
create view ledger as
  select 'ip:'||p.id as key, p.payment_date as txn_date, 'Income'::text as type,
         i.project_name as description, p.account_id, null::uuid as to_account_id,
         p.amount as signed, p.amount, p.reference
    from income_payments p join incomes i on i.id = p.income_id
  union all
  select 'ex:'||e.id, e.expense_date, 'Expense', e.category||coalesce(' · '||e.vendor,''), e.account_id, null,
         -e.amount, e.amount, e.reference
    from expenses e where not (e.is_bill and not e.paid)
  union all
  select 'ld:'||l.id, l.loan_date, 'Loan Disbursement', 'Loan to '||l.borrower_name, l.account_id, null, -l.amount, l.amount, null
    from loans l
  union all
  select 'lr:'||r.id, r.payment_date, 'Loan Repayment', 'Repayment · '||l.borrower_name, r.account_id, null, r.amount, r.amount, r.reference
    from loan_repayments r join loans l on l.id = r.loan_id
  union all
  select 'ip:'||v.id, v.investment_date, 'Investment Purchase', v.name, v.account_id, null, -v.invested_capital, v.invested_capital, null
    from investments v
  union all
  select 'is:'||v.id, v.sale_date, 'Investment Sale', v.name, v.account_id, null, v.sale_proceeds, v.sale_proceeds, null
    from investments v where v.sold
  union all
  select 'tf:'||t.id, t.txn_date, 'Account Transfer', coalesce(t.notes,'Account transfer'), t.from_account_id, t.to_account_id, 0, t.amount, null
    from transfers t;

create view account_balances as
  select a.id, a.name, a.kind, a.opening_balance,
         a.opening_balance
           + coalesce((select sum(signed) from ledger l where l.account_id = a.id and l.type <> 'Account Transfer'),0)
           - coalesce((select sum(amount) from ledger l where l.account_id = a.id and l.type = 'Account Transfer'),0)
           + coalesce((select sum(amount) from ledger l where l.to_account_id = a.id and l.type = 'Account Transfer'),0)
         as balance
    from accounts a;

create view income_summary as
  select i.*, coalesce(sum(p.amount),0) as total_received,
         greatest(i.agreed_value - coalesce(sum(p.amount),0),0) as remaining_balance,
         case when i.agreed_value > 0 then least(round(coalesce(sum(p.amount),0)/i.agreed_value*100,1),100) else 0 end as completion_pct
    from incomes i left join income_payments p on p.income_id = i.id
   group by i.id;

create view loan_summary as
  select l.*, l.amount as original_principal, coalesce(sum(r.amount),0) as total_repaid,
         greatest(l.amount - coalesce(sum(r.amount),0),0) as outstanding_balance,
         case when l.amount - coalesce(sum(r.amount),0) > 0 and l.expected_date < current_date
              then current_date - l.expected_date else 0 end as overdue_days
    from loans l left join loan_repayments r on r.loan_id = l.id
   group by l.id;

create view portfolio_summary as
  select v.*, case when v.sold then 0 else v.current_value end as portfolio_value,
         case when v.sold then 0 else v.current_value - v.invested_capital end as unrealized_gain,
         case when v.sold then coalesce(v.sale_proceeds,0) - v.invested_capital else 0 end as realized_gain
    from investments v;

/* ------------------------------------------------------ row level security
   Owner/Admin: everything. Editor: read + write finance data. Viewer: read only.
   The first signed-in user (when app_users is empty) is treated as Owner. */
create or replace function current_app_role() returns app_role language sql stable security definer set search_path = public as $$
  select coalesce(
    (select role from app_users where lower(email) = lower(auth.jwt() ->> 'email') and active),
    case when not exists (select 1 from app_users) then 'Owner'::app_role else 'Viewer'::app_role end
  );
$$;

do $$
declare t text;
begin
  foreach t in array array['accounts','contacts','categories','incomes','income_payments','expenses','loans',
                           'loan_repayments','investments','valuations','transfers'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "read %1$s" on %1$I for select to authenticated using (true)', t);
    execute format('create policy "write %1$s" on %1$I for all to authenticated
                    using (current_app_role() in (''Owner'',''Admin'',''Editor''))
                    with check (current_app_role() in (''Owner'',''Admin'',''Editor''))', t);
  end loop;
  foreach t in array array['app_users','settings'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "read %1$s" on %1$I for select to authenticated using (true)', t);
    execute format('create policy "admin %1$s" on %1$I for all to authenticated
                    using (current_app_role() in (''Owner'',''Admin''))
                    with check (current_app_role() in (''Owner'',''Admin''))', t);
  end loop;
end $$;

-- views run with the caller's rights so RLS still applies
alter view ledger set (security_invoker = true);
alter view account_balances set (security_invoker = true);
alter view income_summary set (security_invoker = true);
alter view loan_summary set (security_invoker = true);
alter view portfolio_summary set (security_invoker = true);

/* ------------------------------------------------------- receipt storage */
insert into storage.buckets (id, name, public) values ('receipts', 'receipts', false) on conflict do nothing;
create policy "receipts read"  on storage.objects for select to authenticated using (bucket_id = 'receipts');
create policy "receipts write" on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and current_app_role() in ('Owner','Admin','Editor'));

/* ---------------------------------------------------------------- seeds */
insert into categories (name, kind, color) values
  ('Food & Dining','Expense','#8B7CFF'), ('Travel','Expense','#3DE0C5'), ('Fuel','Expense','#FFB547'),
  ('Education','Expense','#FF6B81'), ('Software & Tools','Expense','#5BC0FF'), ('Utilities & Bills','Expense','#C792EA'),
  ('Personal & Living','Expense','#7EE787'), ('Family Support','Expense','#FF9E64'), ('Taxes','Expense','#9AA5FF'),
  ('Donation','Expense','#F78FB3'), ('Interest & Fees','Expense','#FF9E64'), ('Miscellaneous','Expense','#6EE7B7')
on conflict do nothing;
insert into settings (currency, financial_year_start_month, display_name) values ('INR', 4, 'My Finances');
