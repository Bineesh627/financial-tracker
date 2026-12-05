-- Savings goals (sinking funds).
-- Run once, after 0001 and 0002.
--
-- Accounting: a deposit into a goal is an ordinary row in `transfers` tagged with goal_id.
-- Transfers are their own ledger type, so they never count as expenses and never change net worth.
-- A goal's saved amount is derived (sum of its tagged transfers), never typed in.
-- Spending a goal creates a normal `expenses` row from the linked account.

create table goals (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  target_amount numeric(14,2) not null check (target_amount > 0),
  target_date date not null,
  account_id uuid not null references accounts(id) on delete restrict,
  icon text,
  notes text,
  purchased boolean not null default false,
  purchase_date date,
  purchase_amount numeric(14,2) check (purchase_amount is null or purchase_amount > 0),
  expense_id uuid references expenses(id) on delete set null,
  created_at timestamptz not null default now()
);

-- deleting a goal keeps the money where it was moved; the transfers just lose their tag
alter table transfers add column goal_id uuid references goals(id) on delete set null;
create index on transfers (goal_id);

-- a goal deposit must land in the goal's own account
create or replace function check_goal_transfer() returns trigger language plpgsql as $$
declare dest uuid;
begin
  if new.goal_id is not null then
    select account_id into dest from goals where id = new.goal_id;
    if dest is distinct from new.to_account_id then
      raise exception 'A goal deposit must go to the goal''s linked account';
    end if;
  end if;
  return new;
end $$;
create trigger trg_goal_transfer before insert or update on transfers
  for each row execute function check_goal_transfer();

alter table goals enable row level security;
create policy "read goals" on goals for select to authenticated using (true);
create policy "write goals" on goals for all to authenticated
  using (current_app_role() in ('Owner','Admin','Editor'))
  with check (current_app_role() in ('Owner','Admin','Editor'));
