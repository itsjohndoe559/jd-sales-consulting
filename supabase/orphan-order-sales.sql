-- READ ONLY. Finds sales that came from a website order whose order record
-- was later DELETED (Delete Order only removes the order - the sale, stock
-- deduction and paid invoice stay and still count as revenue).
-- Website-order sales are the ones whose invoice has a customer_contact
-- (Add Sale leaves it empty). Safe to run any time; changes nothing.

select
  t.created_at at time zone 'America/Los_Angeles' as sold_at_pacific,
  i.invoice_number,
  t.total,
  t.payment_method,
  t.items,
  i.customer_name,
  i.customer_contact,
  t.voided,
  t.id as transaction_id
from transactions t
join invoices i on i.transaction_id = t.id
where i.customer_contact is not null
  and not exists (select 1 from orders o where o.transaction_id = t.id)
order by t.created_at desc;
