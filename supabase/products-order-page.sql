-- ORDER PAGE fields for products: a customer-facing tag + a product photo.
-- Run once in the Supabase SQL Editor. Safe to re-run.
-- Only ADDS columns and one storage bucket.

alter table products add column if not exists tag text;        -- name shown on /order (blank = use item name)
alter table products add column if not exists image_url text;  -- public photo URL (product-images bucket)
alter table products add column if not exists deal boolean not null default false; -- shows under Deals on /order
alter table products add column if not exists old_price numeric(10,2);                -- struck-through "was" price on deals
alter table products add column if not exists show_on_order boolean not null default true; -- false = hidden from /order
alter table products add column if not exists category smallint check (category between 1 and 3); -- /order category slot

-- Names for the 3 category filters on /order (edited at the top of Inventory).
create table if not exists order_categories (
  slot smallint primary key check (slot between 1 and 3),
  name text not null
);
alter table order_categories enable row level security;
insert into order_categories (slot, name) values
  (1, 'Category 1'), (2, 'Category 2'), (3, 'Category 3')
on conflict (slot) do nothing;

-- Public bucket: product photos are meant to be seen by customers.
-- (business-files stays private - nothing changes there.)
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do update set public = true;

-- Flavors: different styles of the same item, one per line (shared stock).
alter table products add column if not exists flavors text;

-- Open / closed sign on /order (one row). Closed + back_at in the past = open again.
create table if not exists store_status (
  id smallint primary key default 1 check (id = 1),
  is_open boolean not null default true,
  back_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table store_status enable row level security;
insert into store_status (id, is_open) values (1, true) on conflict (id) do nothing;
