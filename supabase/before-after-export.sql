-- BEFORE vs AFTER THE SITE - export for the comparison PDF (1/2/27).
-- READ-ONLY: these only SELECT. Nothing is changed. Safe to re-run anytime.
-- Run each query on its own in the JD Sales Supabase SQL Editor, then use
-- the results' Export -> CSV. No names, phones or addresses are exported
-- (customers are a scrambled code so repeat buyers can still be counted).
-- Site launch: Sun 11/29/2026. Books start: Tue 9/8/2026. Days are Pacific.


-- ===== 1) sales-by-day.csv : every logged sale, per day, site vs not =====
select
  (t.created_at at time zone 'America/Los_Angeles')::date as day,
  (o.id is not null) as from_site,
  count(distinct t.id) as sales,
  sum((li->>'price')::numeric * (li->>'qty')::int) as revenue,
  sum((li->>'qty')::int) as units,
  sum(case when p.cost is not null then (li->>'price')::numeric * (li->>'qty')::int end) as costed_revenue,
  sum(case when p.cost is not null then ((li->>'price')::numeric - p.cost) * (li->>'qty')::int end) as profit
from transactions t
cross join lateral jsonb_array_elements(t.items) li
left join orders o on o.transaction_id = t.id
left join products p on p.sku = li->>'sku'
where not t.voided
  and t.created_at >= '2026-09-08 07:00:00+00'
group by 1, 2
order by 1, 2;


-- ===== 2) items-by-week.csv : each item per week (weeks start Sunday) =====
select
  ((t.created_at at time zone 'America/Los_Angeles')::date
    - extract(dow from (t.created_at at time zone 'America/Los_Angeles'))::int) as week_start,
  li->>'sku' as sku,
  max(li->>'name') as item,
  sum((li->>'qty')::int) as units,
  sum((li->>'price')::numeric * (li->>'qty')::int) as revenue,
  sum(case when p.cost is not null then ((li->>'price')::numeric - p.cost) * (li->>'qty')::int end) as profit
from transactions t
cross join lateral jsonb_array_elements(t.items) li
left join products p on p.sku = li->>'sku'
where not t.voided
  and t.created_at >= '2026-09-08 07:00:00+00'
group by 1, 2
order by 1, 2;


-- ===== 3) site-orders.csv : one row per site order since launch =====
select
  o.order_number,
  o.created_at,
  left(md5(coalesce(o.customer_id::text, 'c:' || o.phone)), 12) as customer,
  o.status,
  coalesce(o.cancel_reason, '') as cancel_reason,
  o.city,
  o.payment_method,
  o.subtotal,
  (select coalesce(sum((d->>'amount')::numeric), 0)
     from jsonb_array_elements(coalesce(o.discounts, '[]'::jsonb)) d
     where d->>'label' = 'Holiday Sale') as sale_discount,
  (select coalesce(sum((d->>'amount')::numeric), 0)
     from jsonb_array_elements(coalesce(o.discounts, '[]'::jsonb)) d
     where d->>'label' = 'Bundle Deal') as bundle_discount,
  o.delivery_fee,
  o.payment_fee,
  (select coalesce(sum((i->>'qty')::int), 0) from jsonb_array_elements(o.items) i) as units
from orders o
where o.created_at >= '2026-11-29 08:00:00+00'
order by o.created_at;
