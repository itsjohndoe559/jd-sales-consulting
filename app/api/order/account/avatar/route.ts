// PUBLIC route (see middleware.ts) but only works for a logged-in customer:
// sets their own profile picture from the jd_customer cookie. Photos go in
// the public `customer-avatars` bucket under a random-ish name.

import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase';
import { CUSTOMER_COOKIE, customerIdFromToken, getCustomer } from '@/lib/customers';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const BUCKET = 'customer-avatars';
const MAX_BYTES = 2 * 1024 * 1024; // the browser shrinks photos to ~400px first
const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

function pathFromUrl(url: string | null | undefined) {
  const marker = `/storage/v1/object/public/${BUCKET}/`;
  if (!url) return null;
  const i = url.indexOf(marker);
  return i === -1 ? null : decodeURIComponent(url.slice(i + marker.length));
}

export async function POST(req: NextRequest) {
  const id = await customerIdFromToken(req.cookies.get(CUSTOMER_COOKIE)?.value);
  if (!id) return NextResponse.json({ error: 'Log In First.' }, { status: 401 });

  const form = await req.formData().catch(() => null);
  const file = form?.get('file');
  if (!(file instanceof Blob)) return NextResponse.json({ error: 'Choose A Photo.' }, { status: 400 });
  const ext = TYPES[file.type];
  if (!ext) return NextResponse.json({ error: 'Use A JPG, PNG Or WebP Photo.' }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: 'Photo Is Too Large.' }, { status: 400 });

  const sb = supabaseServer();
  const customer = await getCustomer(id).catch(() => null);
  if (!customer) return NextResponse.json({ error: 'Log In First.' }, { status: 401 });

  const path = `${id}-${Date.now()}.${ext}`;
  const { error: upError } = await sb.storage
    .from(BUCKET)
    .upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type, upsert: false });
  if (upError) return NextResponse.json({ error: 'Upload Failed. Try Again.' }, { status: 500 });

  const avatarUrl = sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  const { error } = await sb.from('customers').update({ avatar_url: avatarUrl, updated_at: new Date().toISOString() }).eq('id', id);
  if (error) {
    await sb.storage.from(BUCKET).remove([path]);
    return NextResponse.json({ error: 'Upload Failed. Try Again.' }, { status: 500 });
  }
  const old = pathFromUrl(customer.avatar_url);
  if (old) await sb.storage.from(BUCKET).remove([old]);
  return NextResponse.json({ avatarUrl });
}
