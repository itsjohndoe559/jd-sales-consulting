// "New delivery order" email to Johnny. Table-based, inline-styled HTML so
// it renders the same in Gmail / Apple Mail / Outlook, plus a plain-text
// fallback (Gmail threads same-subject emails, see CONTEXT.md item 11).

import { money, dateTime } from './format';
import { contactLabel, directionsUrl, isPhoneContact, type Discount, type OrderItem } from './orders';

export type OrderEmailData = {
  orderNumber: number;
  createdAt: string;
  customerName: string;
  phone: string;
  address: string;
  city: string;
  zip: string;
  notes: string | null;
  items: OrderItem[];
  subtotal: number; // after discounts
  discounts?: Discount[];
  deliveryFee: number;
  paymentFee: number;
  total: number;
  paymentMethod: string;
  adminUrl: string;
  /** No earlier delivered order from this customer - verify before driving out. */
  newCustomer?: boolean;
};

const PAY_COLORS: Record<string, string> = {
  Cash: '#1FAE74',
  Zelle: '#6D1ED4',
  'Apple Pay': '#000000',
  'Cash App': '#00C244',
  PayPal: '#003087',
  Card: '#2B3A55',
};

function esc(s: string) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildOrderEmail(o: OrderEmailData) {
  const cityLine = `${o.city}, CA${o.zip ? ` ${o.zip}` : ''}`;
  const fullAddress = `${o.address}, ${cityLine}`;
  const mapsUrl = directionsUrl(fullAddress);
  const isPhone = isPhoneContact(o.phone);
  const phonePretty = contactLabel(o.phone);
  const units = o.items.reduce((s, i) => s + i.qty, 0);
  const payColor = PAY_COLORS[o.paymentMethod] ?? '#14171A';

  const subject = `${o.newCustomer ? 'NEW CUSTOMER · ' : ''}New Order #${o.orderNumber} · ${money(o.total)} · ${o.city}`;

  const itemRows = o.items
    .map(
      (i) => `
        <tr>
          <td style="padding:10px 0;border-bottom:1px solid #EEF0F2;font-size:14px;color:#14171A;">
            <span style="display:inline-block;min-width:26px;font-weight:700;color:#C8202F;">${i.qty}×</span>${esc(i.name)}
            ${i.flavor ? `<div style="font-size:13px;font-weight:700;color:#14171A;padding-left:26px;">${esc(i.flavor)}</div>` : ''}
            <div style="font-size:12px;color:#8A93A0;padding-left:26px;">${esc(i.sku)}${
              i.tag && i.tag !== i.name ? ` · ${esc(i.tag)}` : ''
            }</div>
          </td>
          <td style="padding:10px 0;border-bottom:1px solid #EEF0F2;font-size:14px;text-align:right;white-space:nowrap;color:#14171A;">${money(
            i.price * i.qty
          )}</td>
        </tr>`
    )
    .join('');

  const sumRow = (label: string, value: string) => `
        <tr>
          <td style="padding:3px 0;font-size:13px;color:#6B7480;">${label}</td>
          <td style="padding:3px 0;font-size:13px;color:#14171A;text-align:right;">${value}</td>
        </tr>`;

  const html = `<!DOCTYPE html>
<html>
<body style="margin:0;padding:0;background:#F3F4F6;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Helvetica,Arial,sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;">${money(o.total)} · ${units} item${units === 1 ? '' : 's'} · ${esc(o.city)} · ${esc(o.paymentMethod)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#F3F4F6;">
    <tr><td align="center" style="padding:24px 12px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#FFFFFF;border-radius:14px;overflow:hidden;border:1px solid #E6E8EA;">

        <tr><td style="background:#14171A;padding:20px 24px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
            <td style="font-size:26px;font-weight:800;line-height:1;">
              <span style="color:#C8202F;">J</span><span style="color:#1FAE74;">D</span>
            </td>
            <td align="right" style="font-size:11px;letter-spacing:2px;color:#8A93A0;font-weight:600;">NEW ORDER</td>
          </tr></table>
        </td></tr>

        <tr><td style="padding:24px 24px 8px;">
          <div style="font-size:13px;color:#8A93A0;letter-spacing:1px;">ORDER #${o.orderNumber} · ${esc(dateTime(o.createdAt))}</div>
          <div style="font-size:40px;font-weight:800;color:#14171A;margin-top:6px;">${money(o.total)}</div>
          <div style="margin-top:10px;">
            <span style="display:inline-block;background:${payColor};color:#FFFFFF;font-size:12px;font-weight:700;padding:5px 12px;border-radius:999px;">${esc(
              o.paymentMethod
            )}</span>
            <span style="display:inline-block;background:#F3F4F6;color:#14171A;font-size:12px;font-weight:700;padding:5px 12px;border-radius:999px;margin-left:4px;">${
              o.deliveryFee === 0 ? 'Free Delivery' : `${money(o.deliveryFee)} Delivery`
            }</span>
          </div>
        </td></tr>

        <tr><td style="padding:16px 24px 4px;">
          <div style="background:#F8F9FA;border-radius:10px;padding:16px;">
            ${o.newCustomer ? `<div style="font-size:18px;font-weight:800;color:#C8202F;letter-spacing:.5px;margin-bottom:10px;">NEW CUSTOMER</div>` : ''}
            <div style="font-size:11px;letter-spacing:1.5px;color:#8A93A0;font-weight:700;margin-bottom:8px;">DELIVER TO</div>
            ${o.customerName ? `<div style="font-size:15px;font-weight:700;color:#14171A;">${esc(o.customerName)}</div>` : ''}
            <a href="${mapsUrl}" style="font-size:15px;color:#14171A;text-decoration:none;font-weight:${o.customerName ? 400 : 700};">${esc(
              o.address
            )}<br>${esc(cityLine)}</a>
            <div style="margin-top:12px;">
              ${
                isPhone
                  ? `<a href="tel:${o.phone}" style="display:inline-block;background:#1FAE74;color:#FFFFFF;font-size:13px;font-weight:700;text-decoration:none;padding:8px 14px;border-radius:8px;">Call ${phonePretty}</a>`
                  : `<span style="display:inline-block;background:#1FAE74;color:#FFFFFF;font-size:13px;font-weight:700;padding:8px 14px;border-radius:8px;">${esc(phonePretty)}</span>`
              }
              <a href="${mapsUrl}" style="display:inline-block;background:#FFFFFF;border:1px solid #D9DCE0;color:#14171A;font-size:13px;font-weight:700;text-decoration:none;padding:7px 14px;border-radius:8px;margin-left:6px;">Directions</a>
            </div>
            ${
              o.notes
                ? `<div style="margin-top:14px;padding:10px 12px;background:#FFF7E6;border-left:3px solid #F2A93B;border-radius:4px;font-size:13px;color:#14171A;"><b>Notes:</b> ${esc(
                    o.notes
                  )}</div>`
                : ''
            }
          </div>
        </td></tr>

        <tr><td style="padding:16px 24px 0;">
          <div style="font-size:11px;letter-spacing:1.5px;color:#8A93A0;font-weight:700;">ITEMS (${units})</div>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${itemRows}</table>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:10px;">
            ${sumRow('Items', money(o.subtotal + (o.discounts ?? []).reduce((s, d) => s + d.amount, 0)))}
            ${(o.discounts ?? []).map((d) => sumRow(esc(d.label), `-${money(d.amount)}`)).join('')}
            ${sumRow('Delivery', o.deliveryFee === 0 ? 'Free' : money(o.deliveryFee))}
            ${o.paymentFee > 0 ? sumRow(`${esc(o.paymentMethod)} Fee`, money(o.paymentFee)) : ''}
            <tr>
              <td style="padding:8px 0 0;font-size:16px;font-weight:800;color:#14171A;border-top:1px solid #EEF0F2;">Total</td>
              <td style="padding:8px 0 0;font-size:16px;font-weight:800;color:#14171A;text-align:right;border-top:1px solid #EEF0F2;">${money(
                o.total
              )}</td>
            </tr>
          </table>
        </td></tr>

        <tr><td align="center" style="padding:24px;">
          <a href="${o.adminUrl}" style="display:block;background:#C8202F;color:#FFFFFF;font-size:15px;font-weight:700;text-decoration:none;padding:14px;border-radius:999px;">Open Order Admin</a>
        </td></tr>
      </table>
      <div style="font-size:11px;color:#8A93A0;margin-top:12px;">JD Sales and Consulting L.L.C.</div>
    </td></tr>
  </table>
</body>
</html>`;

  const text = [
    `${o.newCustomer ? 'NEW CUSTOMER - ' : ''}NEW ORDER #${o.orderNumber} - ${money(o.total)} (${o.paymentMethod})`,
    '',
    'DELIVER TO',
    o.customerName || null,
    fullAddress,
    phonePretty,
    o.notes ? `Notes: ${o.notes}` : null,
    '',
    'ITEMS',
    ...o.items.map((i) => `${i.qty} x ${i.name}${i.flavor ? ` - ${i.flavor}` : ''} (${i.sku}) - ${money(i.price * i.qty)}`),
    '',
    `Items: ${money(o.subtotal + (o.discounts ?? []).reduce((s, d) => s + d.amount, 0))}`,
    ...(o.discounts ?? []).map((d) => `${d.label}: -${money(d.amount)}`),
    `Delivery: ${o.deliveryFee === 0 ? 'Free' : money(o.deliveryFee)}`,
    o.paymentFee > 0 ? `${o.paymentMethod} Fee: ${money(o.paymentFee)}` : null,
    `Total: ${money(o.total)}`,
    '',
    `Order Admin: ${o.adminUrl}`,
  ]
    .filter((l): l is string => l !== null)
    .join('\n');

  return { subject, html, text };
}
