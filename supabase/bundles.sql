-- 2 For bundle pricing (run once in the Supabase SQL editor)
alter table products add column if not exists bundle_price numeric(10,2);
alter table orders add column if not exists discounts jsonb not null default '[]'::jsonb;
