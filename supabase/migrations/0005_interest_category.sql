-- Adds the "Interest & Fees" expense category used by Loans & Payables.
-- Safe to run more than once.
insert into categories (name, kind, color) values ('Interest & Fees', 'Expense', '#FF9E64')
on conflict (name) do nothing;
