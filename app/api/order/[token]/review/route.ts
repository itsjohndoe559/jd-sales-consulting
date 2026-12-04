// PUBLIC (no login) - see middleware.ts. The customer leaves 1-5 stars +
// optional feedback on their own order (identified by its private link),
// once it's Delivered, one time only. 1-2 stars also emails JD Sales.

import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase';
import { sendEmail } from '@/lib/emailService';
import { orderNotifyRecipients } from '@/lib/ordersData';
import { contactLabel, type Order } from '@/lib/orders';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

function esc(s: string) {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export async function POST(req: NextRequest, { params }: { params: { token: string } }) {
  if (!/^[a-f0-9]{32}$/.test(params.token)) return NextResponse.json({ error: 'Order Not Found.' }, { status: 404 });
  const body = (await req.json().catch(() => ({}))) as { rating?: unknown; feedback?: unknown };
  const rating = Number(body.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return NextResponse.json({ error: 'Pick 1 To 5 Stars.' }, { status: 400 });
  }
  const feedback =
    typeof body.feedback === 'string' ? body.feedback.trim().replace(/\s+\n/g, '\n').slice(0, 1000) || null : null;

  const sb = supabaseServer();
  const { data: o } = await sb.from('orders').select('*').eq('public_token', params.token).maybeSingle();
  const order = o as Order | null;
  if (!order) return NextResponse.json({ error: 'Order Not Found.' }, { status: 404 });
  if (order.status !== 'delivered') {
    return NextResponse.json({ error: 'You Can Review Once Your Order Is Delivered.' }, { status: 409 });
  }

  const { data: saved, error } = await sb
    .from('order_reviews')
    .insert({ order_id: order.id, customer_id: order.customer_id ?? null, rating, feedback })
    .select('rating, feedback, created_at')
    .single();
  if (error) {
    const dup = /duplicate|unique/i.test(error.message);
    return NextResponse.json(
      { error: dup ? 'You Already Reviewed This Order.' : 'Could Not Save Your Review. Try Again.' },
      { status: dup ? 409 : 500 }
    );
  }

  // Low rating -> let JD Sales know right away. Never fails the review.
  if (rating <= 2) {
    try {
      const to = orderNotifyRecipients();
      if (to.length && process.env.RESEND_API_KEY) {
        const stars = '★'.repeat(rating) + '☆'.repeat(5 - rating);
        const who = `${order.customer_name || 'Customer'} (${contactLabel(order.phone)})`;
        const text = [
          `LOW REVIEW: ${stars} on order #${order.order_number}`,
          who,
          feedback ? `Feedback: ${feedback}` : 'No feedback written.',
          '',
          `Order Admin: ${req.nextUrl.origin}/order-adminJD`,
        ].join('\n');
        const html = `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;font-size:15px;color:#14171A;">
          <div style="font-size:20px;font-weight:800;color:#C8202F;">LOW REVIEW ${stars}</div>
          <div style="margin-top:6px;">Order #${order.order_number} · ${esc(who)}</div>
          <div style="margin-top:12px;padding:10px 12px;background:#FFF7E6;border-left:3px solid #F2A93B;">${
            feedback ? esc(feedback) : '<i>No feedback written.</i>'
          }</div>
          <div style="margin-top:14px;"><a href="${req.nextUrl.origin}/order-adminJD">Open Order Admin</a></div></div>`;
        await sendEmail(to, `LOW REVIEW ${stars} · Order #${order.order_number}`, html, text);
      }
    } catch (e) {
      console.error('Low review email failed:', e);
    }
  }

  return NextResponse.json({
    review: { rating: Number(saved.rating), feedback: saved.feedback, createdAt: saved.created_at },
  });
}
