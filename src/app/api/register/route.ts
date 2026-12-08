import { NextRequest, NextResponse } from 'next/server';
import { emailBienvenue, limite } from '@/lib/emails';

const WC_URL    = process.env.NEXT_PUBLIC_WC_URL    || 'https://shop.toprix.tn';
const WC_KEY    = process.env.WC_CONSUMER_KEY        || '';
const WC_SECRET = process.env.WC_CONSUMER_SECRET     || '';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const url = new URL(`${WC_URL}/wp-json/wc/v3/customers`);
    url.searchParams.set('consumer_key', WC_KEY);
    url.searchParams.set('consumer_secret', WC_SECRET);

    const res = await fetch(url.toString(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return NextResponse.json({ error: err.message || 'WC error' }, { status: 400 });
    }

    const data = await res.json();

    // Email de bienvenue envoye par le serveur une fois le compte cree (non bloquant, 3 par heure et par IP).
    const ip = req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for')?.split(',')[0].trim() || 'inconnue';
    if (data.email && limite(`bienvenue:${ip}`, 3)) {
      emailBienvenue(String(data.email), String(data.first_name ?? ''), String(data.last_name ?? ''))
        .catch(e => console.error('[register] email:', e instanceof Error ? e.message : e));
    }

    return NextResponse.json({ id: data.id });
  } catch {
    return NextResponse.json({ error: 'Server error' }, { status: 500 });
  }
}
