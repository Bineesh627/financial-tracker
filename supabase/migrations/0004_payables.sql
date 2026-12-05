-- Loans & Payables: money you borrowed and must pay back.
-- Run once, after 0001, 0002 and 0003.
--
-- Accounting
--  * Borrowed money credited to an account shows in the ledger as "Loan Inflow" (not Income).
--  * The principal part of a repayment shows as "Debt Repayment" (not an Expense).
--  * The interest part of a repayment is a normal row in `expenses`, category "Interest & Fees",
--    linked from the payment by interest_expense_id.
--  * Remaining balance is derived: borrowed amount minus principal repaid. It is never typed in.

create table if not exists payables (
  id uuid primary key default gen_random_uuid(),
  lender_name text not null,
  principal numeric(14,2) not null check (principal > 0),
  interest_rate numeric(6,2) not null default 0,
  start_date date not null default current_date,
  due_date date,
  emi numeric(14,2) check (emi is null or emi > 0),
  credited_account_id uuid references accounts(id) on delete restrict,
  notes text,
  created_at timestamptz not null default now()
);

create table if not exists payable_payments (
  id uuid primary key default gen_random_uuid(),
  payable_id uuid not null references payables(id) on delete cascade,
  payment_date date not null default current_date,
  account_id uuid not null references accounts(id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),          -- total paid out of the account
  interest_portion numeric(14,2) not null default 0 check (interest_portion >= 0),
  notes text,
  interest_expense_id uuid references expenses(id) on delete set null,
  created_at timestamptz not null default now(),
  check (interest_portion <= amount)
);
create index if not exists payable_payments_payable_id_idx on payable_payments (payable_id);

-- principal repaid can never exceed what was borrowed
create or replace function check_payable_balance() returns trigger language plpgsql as $$
declare pid uuid; borrowed numeric; repaid numeric;
begin
  pid := coalesce(new.payable_id, old.payable_id);
  select principal into borrowed from payables where id = pid;
  if borrowed is null then return null; end if;
  select coalesce(sum(amount - interest_portion), 0) into repaid from payable_payments where payable_id = pid;
  if repaid > borrowed then
    raise exception 'Principal repaid (%) would exceed the amount borrowed (%)', repaid, borrowed;
  end if;
  return null;
end $$;
drop trigger if exists trg_payable_balance on payable_payments;
create trigger trg_payable_balance after insert or update or delete on payable_payments
  for each row execute function check_payable_balance();

-- ledger: same as before, plus the two new event types
create or replace view ledger as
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
  select 'pb:'||b.id, b.start_date, 'Loan Inflow', 'Borrowed from '||b.lender_name, b.credited_account_id, null, b.principal, b.principal, null
    from payables b where b.credited_account_id is not null
  union all
  select 'pr:'||x.id, x.payment_date, 'Debt Repayment', 'Repayment · '||b.lender_name, x.account_id, null,
         -(x.amount - x.interest_portion), (x.amount - x.interest_portion)::numeric(14,2), null
    from payable_payments x join payables b on b.id = x.payable_id
   where x.amount - x.interest_portion > 0
  union all
  select 'tf:'||t.id, t.txn_date, 'Account Transfer', coalesce(t.notes,'Account transfer'), t.from_account_id, t.to_account_id, 0, t.amount, null
    from transfers t;
alter view ledger set (security_invoker = true);

create or replace view payable_summary as
  select b.*,
         coalesce(sum(x.amount - x.interest_portion), 0) as principal_paid,
         coalesce(sum(x.interest_portion), 0) as interest_paid,
         greatest(b.principal - coalesce(sum(x.amount - x.interest_portion), 0), 0) as remaining_balance
    from payables b left join payable_payments x on x.payable_id = b.id
   group by b.id;
alter view payable_summary set (security_invoker = true);

do $$
declare t text;
begin
  foreach t in array array['payables','payable_payments'] loop
    execute format('alter table %I enable row level security', t);
    execute format('drop policy if exists "read %1$s" on %1$I', t);
    execute format('drop policy if exists "write %1$s" on %1$I', t);
    execute format('create policy "read %1$s" on %1$I for select to authenticated using (true)', t);
    execute format('create policy "write %1$s" on %1$I for all to authenticated
                    using (current_app_role() in (''Owner'',''Admin'',''Editor''))
                    with check (current_app_role() in (''Owner'',''Admin'',''Editor''))', t);
  end loop;
end $$;