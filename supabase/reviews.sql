-- ORDER REVIEWS: 1-5 stars + optional app/delivery feedback, one per order,
-- left by the customer on their order page once it's Delivered.
-- Run once in the Supabase SQL Editor. Safe to re-run. Private (admin only).

create table if not exists order_reviews (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null unique references orders(id) on delete cascade,
  customer_id uuid references customers(id) on delete set null,
  rating smallint not null check (rating between 1 and 5),
  feedback text,
  created_at timestamptz not null default now()
);
create index if not exists idx_order_reviews_created on order_reviews(created_at desc);
alter table order_reviews enable row level security;
