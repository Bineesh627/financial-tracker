-- Money received that is not income and not owed back: gifts, refunds, reimbursements.
-- It raises an account's balance but is never counted as income. Run once.
create table gifts (
  id uuid primary key default gen_random_uuid(),
  received_date date not null default current_date,
  amount numeric(14,2) not null check (amount > 0),
  account_id uuid not null references accounts(id) on delete restrict,
  kind text not null default 'Gift' check (kind in ('Gift','Refund','Reimbursement','Other')),
  from_name text,
  notes text,
  created_at timestamptz not null default now()
);
create index on gifts (account_id);

alter table gifts enable row level security;
create policy "read gifts" on gifts for select to authenticated using (true);
create policy "write gifts" on gifts for all to authenticated
  using (current_app_role() in ('Owner','Admin','Editor'))
  with check (current_app_role() in ('Owner','Admin','Editor'));
