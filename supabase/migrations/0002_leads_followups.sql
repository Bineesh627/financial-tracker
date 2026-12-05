-- Leads pipeline and follow-up reminders.
-- Run this once in the Supabase SQL editor AFTER 0001_init.sql.

create type lead_stage as enum ('New','Contacted','Proposal Sent','Negotiation','Won','Lost');
create type follow_up_channel as enum ('Call','WhatsApp','Email','Meeting','Other');

create table leads (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  company text,
  phone text,
  email text,
  source text not null default 'Other',
  interest text not null default '',
  expected_value numeric(14,2) not null default 0 check (expected_value >= 0),
  stage lead_stage not null default 'New',
  created_date date not null default current_date,
  lost_reason text,
  notes text,
  converted_client_id uuid references contacts(id) on delete set null,
  created_at timestamptz not null default now(),
  check (stage <> 'Lost' or coalesce(lost_reason, '') <> '')   -- always record why a lead was lost
);

-- A follow-up is about a lead OR an unpaid income record, never both and never neither.
create table follow_ups (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid references leads(id) on delete cascade,
  income_id uuid references incomes(id) on delete cascade,
  due_date date not null,
  channel follow_up_channel not null default 'Call',
  note text not null default '',
  done boolean not null default false,
  done_date date,
  outcome text,
  created_at timestamptz not null default now(),
  check ((lead_id is not null)::int + (income_id is not null)::int = 1)
);

create index on leads (stage);
create index on follow_ups (due_date) where not done;
create index on follow_ups (lead_id);
create index on follow_ups (income_id);

do $$
declare t text;
begin
  foreach t in array array['leads','follow_ups'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "read %1$s" on %1$I for select to authenticated using (true)', t);
    execute format('create policy "write %1$s" on %1$I for all to authenticated
                    using (current_app_role() in (''Owner'',''Admin'',''Editor''))
                    with check (current_app_role() in (''Owner'',''Admin'',''Editor''))', t);
  end loop;
end $$;

-- who still owes you, by how many days late (matches the Pending Payments page)
create view pending_payments as
  select s.id as income_id, s.client_id, c.name as client_name, c.phone as client_phone, s.project_name,
         s.due_date, s.agreed_value, s.total_received, s.remaining_balance,
         greatest(current_date - s.due_date, 0) as days_late,
         case when s.due_date is null or s.due_date >= current_date then 'Not due yet'
              when current_date - s.due_date <= 30 then '1–30 days late'
              when current_date - s.due_date <= 60 then '31–60 days late'
              else '60+ days late' end as age_bucket
    from income_summary s left join contacts c on c.id = s.client_id
   where s.remaining_balance > 0 and s.status <> 'Upcoming / Possible';
alter view pending_payments set (security_invoker = true);
