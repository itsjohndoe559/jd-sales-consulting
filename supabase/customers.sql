-- CUSTOMER ACCOUNTS for /order (no passwords).
-- Run once in the Supabase SQL Editor. Safe to re-run.
--
-- An account = one contact (phone / Instagram / Snapchat) + a name. It is
-- created automatically the first time that contact places an order.
-- contact is the account key: phone = 10 digits, handles = lowercase
-- username without the @.

create table if not exists customers (
  id uuid primary key default gen_random_uuid(),
  contact_type text not null check (contact_type in ('phone', 'ig', 'snap')),
  contact text not null,
  name text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_order_at timestamptz,
  unique (contact_type, contact)
);
alter table customers enable row level security;

alter table orders add column if not exists customer_id uuid references customers(id) on delete set null;
create index if not exists idx_orders_customer on orders(customer_id, created_at);

-- Backfill: past orders whose contact was a 10-digit phone number.
insert into customers (contact_type, contact, name, created_at, last_order_at)
select 'phone', phone,
       coalesce((array_agg(customer_name order by created_at desc))[1], ''),
       min(created_at), max(created_at)
from orders
where phone ~ '^[0-9]{10}$'
group by phone
on conflict (contact_type, contact) do nothing;

update orders o
set customer_id = c.id
from customers c
where o.customer_id is null
  and c.contact_type = 'phone'
  and c.contact = o.phone;

-- Profile pictures (customers tap their avatar to set one).
alter table customers add column if not exists avatar_url text;
insert into storage.buckets (id, name, public)
values ('customer-avatars', 'customer-avatars', true)
on conflict (id) do update set public = true;

-- Log-in rate limit: failed lookups per IP (max 10 / hour, see lib/customers.ts).
create table if not exists login_attempts (
  id bigint generated always as identity primary key,
  ip text not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_login_attempts_ip on login_attempts(ip, created_at);
alter table login_attempts enable row level security;
