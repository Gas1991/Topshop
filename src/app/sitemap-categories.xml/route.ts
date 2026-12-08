import { NextResponse } from 'next/server';
import { api } from '@/lib/woocommerce';

const SITE = process.env.NEXT_PUBLIC_SITE_URL || 'https://shop.toprix.tn';

export const revalidate = 3600; // 1h

/** Adresses francaises des categories (une par nom francais, categories en double fusionnees). */
export async function GET() {
  const BAD = ['non-classe', 'other-categories', 'uncategorized', 'autre'];
  const categories = await api.categories.all().catch(() => []);
  const clean = categories.filter(c => !BAD.some(b => c.slug.startsWith(b)));

  const urls = clean.map(c => `
  <url>
    <loc>${SITE}/categorie/${encodeURIComponent(c.slug)}</loc>
    <changefreq>daily</changefreq>
    <priority>0.8</priority>
  </url>`).join('');

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls}
</urlset>`;

  return new NextResponse(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, stale-while-revalidate=600',
    },
  });
}
