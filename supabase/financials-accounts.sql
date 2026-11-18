-- FINANCIALS: accounts you can add to over time (checking, savings, credit, debit).
-- Run once in the Supabase SQL Editor. Safe to re-run.
-- Keeps every existing ledger row exactly as it is.

create table if not exists ledger_accounts (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  type text not null check (type in ('checking', 'savings', 'credit', 'debit')),
  color text not null default '#8A93A0',
  sort integer not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table ledger_accounts enable row level security;

-- The 4 original accounts + the 2 BoFA cards.
insert into ledger_accounts (name, type, color, sort) values
  ('Tucoemas Checking',          'checking', '#F28C28', 1),
  ('Tucoemas Savings',           'savings',  '#F6C08A', 2),
  ('BoFA Checking',              'checking', '#E8828B', 3),
  ('Chase Checking',             'checking', '#6FA8DC', 4),
  ('BoFA Customized Cash Rewards', 'credit', '#B39DDB', 5),
  ('BoFA Unlimited Cash Rewards',  'credit', '#80CBC4', 6)
on conflict (name) do nothing;

-- Swap the old hard-coded 4-account rule for a link to ledger_accounts,
-- so new accounts work and renaming an account updates its ledger rows.
alter table ledger_entries drop constraint if exists ledger_entries_account_check;
alter table ledger_entries drop constraint if exists ledger_entries_account_fkey;
alter table ledger_entries
  add constraint ledger_entries_account_fkey
  foreign key (account) references ledger_accounts(name) on update cascade;
