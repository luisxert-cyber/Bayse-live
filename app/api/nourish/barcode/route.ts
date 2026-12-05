import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { foodBarcode, packagedFood } from '@/lib/nourish/barcode';

export async function GET(request: Request) {
  const code = foodBarcode(new URL(request.url).searchParams.get('code') ?? '');
  if (!code) return NextResponse.json({ error: 'invalid' }, { status: 400 });
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user || user.is_anonymous) return NextResponse.json({ error: 'sign-in' }, { status: 401 });
  const { data: allowed } = await supabase.rpc('has_entitlement', { k: 'nutrition' });
  if (allowed !== true) return NextResponse.json({ error: 'access' }, { status: 403 });

  try {
    const url = new URL(`https://world.openfoodfacts.org/api/v2/product/${code}.json`);
    url.searchParams.set('fields', 'product_name,nutriments');
    const response = await fetch(url, {
      headers: { 'User-Agent': 'The BAYSE Club/1.0 (https://www.thebayseclub.com)' },
      next: { revalidate: 3600 },
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
    });
    if (response.status === 404) return NextResponse.json({ error: 'not-found' }, { status: 404 });
    if (!response.ok) throw new Error('Product lookup failed');
    const data = await response.json() as { product?: unknown };
    const food = packagedFood(data.product);
    return food
      ? NextResponse.json(food, { headers: { 'Cache-Control': 'private, no-store' } })
      : NextResponse.json({ error: 'not-found' }, { status: 404 });
  } catch {
    return NextResponse.json({ error: 'unavailable' }, { status: 503 });
  }
}
