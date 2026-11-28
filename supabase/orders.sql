-- DELIVERY ORDERS (public /order page + dashboard /orders queue).
-- Run once in the Supabase SQL Editor. Safe to re-run.
-- Only ADDS one new table - nothing existing is touched.
--
-- An order is NOT a sale. Nothing here touches transactions, inventory,
-- invoices, P&L or Reports until Johnny marks the order Delivered - at
-- that point the site creates the real transaction + inventory deduction
-- + paid invoice, and stores the transaction id back on the order.

create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  order_number bigint generated always as identity (start with 1001) unique,
  -- Random, unguessable id used in the customer's status link
  -- (/order/<public_token>). Never expose the internal id publicly.
  public_token text unique not null,

  customer_name text not null,
  phone text not null,          -- digits only, e.g. '5595551234'
  address_line text not null,   -- street + apt/unit
  city text not null,           -- one of the delivery-zone cities (lib/orders.ts)
  zip text not null,
  notes text,

  items jsonb not null,         -- [{ sku, name, price, qty }] priced by the server
  subtotal numeric(10,2) not null,
  delivery_fee numeric(10,2) not null default 0,
  payment_fee numeric(10,2) not null default 0,  -- $1 for Cash App / PayPal / Card
  total numeric(10,2) not null,
  payment_method text not null, -- 'Cash' | 'Zelle' | 'Apple Pay' | 'Cash App' | 'PayPal' | 'Card'

  status text not null default 'new' check (
    status in ('new', 'accepted', 'on_the_way', 'delivered', 'cancelled')
  ),
  accepted_at timestamptz,
  on_the_way_at timestamptz,
  delivered_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text,

  transaction_id uuid references transactions(id),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_orders_status on orders(status, created_at);
create index if not exists idx_orders_phone on orders(phone, created_at);

alter table orders enable row level security;
