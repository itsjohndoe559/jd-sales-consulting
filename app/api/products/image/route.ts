// Dashboard-only (behind login). Upload or remove a product photo for the
// public /order page. Photos live in the PUBLIC `product-images` bucket -
// unlike business-files, these are meant to be seen by customers.

import { NextRequest, NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

const BUCKET = 'product-images';
const MAX_BYTES = 4 * 1024 * 1024;
const TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

function pathFromUrl(url: string | null | undefined) {
  const marker = `/storage/v1/object/public/${BUCKET}/`;
  if (!url) return null;
  const i = url.indexOf(marker);
  return i === -1 ? null : decodeURIComponent(url.slice(i + marker.length));
}

async function currentImage(sb: ReturnType<typeof supabaseServer>, sku: string) {
  const { data } = await sb.from('products').select('image_url').eq('sku', sku).maybeSingle();
  return (data?.image_url as string | null) ?? null;
}

export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  const sku = form?.get('sku');
  const file = form?.get('file');
  if (typeof sku !== 'string' || !sku || !(file instanceof Blob)) {
    return NextResponse.json({ error: 'sku and file are required' }, { status: 400 });
  }
  const ext = TYPES[file.type];
  if (!ext) return NextResponse.json({ error: 'Use A JPG, PNG Or WebP Photo.' }, { status: 400 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: 'Photo Is Too Large (4 MB Max).' }, { status: 400 });

  const sb = supabaseServer();
  const old = await currentImage(sb, sku);
  const path = `${sku.replace(/[^A-Za-z0-9_-]/g, '_')}-${Date.now()}.${ext}`;

  const { error: upError } = await sb.storage
    .from(BUCKET)
    .upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type, upsert: false });
  if (upError) return NextResponse.json({ error: upError.message }, { status: 500 });

  const image_url = sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  const { data, error } = await sb.from('products').update({ image_url }).eq('sku', sku).select().single();
  if (error) {
    await sb.storage.from(BUCKET).remove([path]);
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const oldPath = pathFromUrl(old);
  if (oldPath) await sb.storage.from(BUCKET).remove([oldPath]);

  return NextResponse.json({ product: data });
}

export async function DELETE(req: NextRequest) {
  const { sku } = (await req.json().catch(() => ({}))) as { sku?: string };
  if (!sku) return NextResponse.json({ error: 'sku is required' }, { status: 400 });

  const sb = supabaseServer();
  const old = await currentImage(sb, sku);
  const { error } = await sb.from('products').update({ image_url: null }).eq('sku', sku);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const oldPath = pathFromUrl(old);
  if (oldPath) await sb.storage.from(BUCKET).remove([oldPath]);
  return NextResponse.json({ ok: true });
}
