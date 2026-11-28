-- ORDER PAGE fields for products: a customer-facing tag + a product photo.
-- Run once in the Supabase SQL Editor. Safe to re-run.
-- Only ADDS columns and one storage bucket.

alter table products add column if not exists tag text;        -- name shown on /order (blank = use item name)
alter table products add column if not exists image_url text;  -- public photo URL (product-images bucket)
alter table products add column if not exists deal boolean not null default false; -- shows under Deals on /order
alter table products add column if not exists old_price numeric(10,2);                -- struck-through "was" price on deals
alter table products add column if not exists show_on_order boolean not null default true; -- false = hidden from /order

-- Public bucket: product photos are meant to be seen by customers.
-- (business-files stays private - nothing changes there.)
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do update set public = true;
