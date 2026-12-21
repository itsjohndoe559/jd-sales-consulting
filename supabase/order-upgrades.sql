-- /order upgrades (12/21/26). Safe to re-run.

-- 1) Idempotency: one checkout attempt can only ever create one order,
--    even if Confirm Order is double-tapped or retried on bad signal.
alter table orders add column if not exists idempotency_key text;
create unique index if not exists orders_idempotency_key_key
  on orders (idempotency_key) where idempotency_key is not null;

-- 2) Browsing signals for the personal menu (logged-in customers only).
--    kind: add (put in cart), remove (taken out of cart), flavors (opened the
--    flavor picker), search (added while searching). No addresses, no prices.
--    Rows older than 90 days are cleaned up automatically by the site.
create table if not exists menu_events (
  id bigserial primary key,
  customer_id uuid not null references customers(id) on delete cascade,
  sku text not null,
  kind text not null check (kind in ('add', 'remove', 'flavors', 'search')),
  created_at timestamptz not null default now()
);
create index if not exists menu_events_customer_idx on menu_events (customer_id, created_at desc);
create index if not exists menu_events_created_idx on menu_events (created_at);
alter table menu_events enable row level security;
