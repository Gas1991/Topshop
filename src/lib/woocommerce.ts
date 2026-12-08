/**
 * WooCommerce REST API client
 * Docs: https://woocommerce.github.io/woocommerce-rest-api-docs/
 */

import { categorieFr, slugFr, CATEGORIES_EN_DERNIER } from './categories';
import { decodeEntities } from './seo';
import { nettoyerDescription, casseNom } from './textes';
import { texteProduit, texteVersHtml, slugPourWc } from './textes-produits';

const WC_URL    = process.env.NEXT_PUBLIC_WC_URL    || 'https://shop.toprix.tn';
const WC_KEY    = process.env.WC_CONSUMER_KEY        || '';
const WC_SECRET = process.env.WC_CONSUMER_SECRET     || '';
const SITE_PUBLIC = process.env.NEXT_PUBLIC_SITE_URL || 'https://shop.toprix.tn';

/** Cache des reponses WooCommerce : 1 jour (prix et stocks changent environ une fois par semaine).
 * Un produit cree, modifie ou supprime vide ce cache tout de suite (webhook wc-product -> revalidateTag).
 * Moins d'appels a WordPress = tableau de bord wc.toprix.tn plus rapide (meme petit serveur). */
export const WC_CACHE = 86400;
export const WC_TAG = 'wc';

async function wcFetch<T>(endpoint: string, params: Record<string, string | number> = {}, revalidate = WC_CACHE): Promise<T> {
  const url = new URL(`${WC_URL}/wp-json/wc/v3/${endpoint}`);
  url.searchParams.set('consumer_key', WC_KEY);
  url.searchParams.set('consumer_secret', WC_SECRET);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, String(v)));

  const res = await fetch(url.toString(), { next: { revalidate, tags: [WC_TAG] } });
  if (!res.ok) throw new Error(`WC API error: ${res.status} ${endpoint}`);
  return franciser(await res.json());
}

export interface PagedResult<T> {
  data: T;
  total: number;
  totalPages: number;
}

async function wcFetchPaged<T>(endpoint: string, params: Record<string, string | number> = {}, revalidate = WC_CACHE): Promise<PagedResult<T>> {
  const url = new URL(`${WC_URL}/wp-json/wc/v3/${endpoint}`);
  url.searchParams.set('consumer_key', WC_KEY);
  url.searchParams.set('consumer_secret', WC_SECRET);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, String(v)));

  const res = await fetch(url.toString(), { next: { revalidate, tags: [WC_TAG] } });
  if (!res.ok) throw new Error(`WC API error: ${res.status} ${endpoint}`);

  const total      = parseInt(res.headers.get('X-WP-Total')      || '0', 10);
  const totalPages = parseInt(res.headers.get('X-WP-TotalPages') || '1', 10);
  const data       = franciser(await res.json() as T);
  return { data, total, totalPages };
}

/* ── Types ─────────────────────────────────────────────────────── */
export interface WCImage {
  id: number;
  src: string;
  alt: string;
}

export interface WCProduct {
  id: number;
  name: string;
  slug: string;
  sku: string;
  permalink: string;
  price: string;
  regular_price: string;
  sale_price: string;
  on_sale: boolean;
  average_rating: string;
  rating_count: number;
  images: WCImage[];
  categories: { id: number; name: string; slug: string; wcSlug?: string }[];
  tags: { id: number; name: string; slug: string }[];
  stock_status: string;
  short_description: string;
  description: string;
  meta_data: { key: string; value: string }[];
}

export interface WCCategory {
  id: number;
  name: string;
  /** Adresse francaise utilisee par le site (/categorie/<slug>). */
  slug: string;
  /** Adresse WooCommerce d'origine (souvent en arabe). */
  wcSlug?: string;
  /** Toutes les categories WooCommerce reunies sous ce nom francais. */
  ids?: number[];
  count: number;
  image: WCImage | null;
  parent: number;
  icon?: string;
}

/** Categorie trouvee par son adresse ; `ancienne` = adresse WooCommerce d'origine (a renvoyer vers la francaise). */
export type CategorieTrouvee = WCCategory & { ids: number[]; ancienne: boolean };

const PAS_AFFICHEES = ['non-classe', 'uncategorized'];

function decoder(slug: string): string {
  try { return decodeURIComponent(slug); } catch { return slug; }
}

/** Remplace les noms de categories (arabe) par leur nom francais, dans les produits comme dans les categories.
 * Decode aussi les entites HTML des noms ("Coeur &amp; Coeur" -> "Coeur & Coeur"). */
function franciser<T>(data: T): T {
  if (!Array.isArray(data)) return data;
  return data.map(item => {
    if (item && Array.isArray(item.categories)) {
      const t = typeof item.id === 'number' ? texteProduit(item.id) : undefined;
      return {
        ...item,
        ...(typeof item.name === 'string' ? { name: t?.nom ?? casseNom(decodeEntities(item.name)) } : {}),
        ...(typeof item.description === 'string' ? { description: t?.description ? texteVersHtml(t.description) : nettoyerDescription(item.description) } : {}),
        ...(typeof item.short_description === 'string' ? { short_description: t?.description ? '' : nettoyerDescription(item.short_description) } : {}),
        // produit renomme : nouvelle adresse, et plus aucune trace de l'ancienne (qui pouvait contenir une marque)
        ...(t?.slug ? { slug: t.slug, permalink: `${SITE_PUBLIC}/produit/${t.slug}` } : {}),
        ...(t?.sansMarque ? { tags: [] } : {}),
        categories: item.categories.map((c: { name: string; slug: string }) => ({
          ...c,
          name: categorieFr(decodeEntities(c.name)).name,
          wcSlug: c.slug,
          slug: slugFr(decodeEntities(c.name)) || c.slug,
        })),
      };
    }
    if (item && typeof item.count === 'number' && 'parent' in item) {
      const nom = decodeEntities(item.name);
      return { ...item, ...categorieFr(nom), wcSlug: item.slug, slug: slugFr(nom) || item.slug };
    }
    return item;
  }) as T;
}

/* ── Helpers ────────────────────────────────────────────────────── */
export function getProductImage(p: WCProduct): string {
  if (p.images?.[0]?.src) return p.images[0].src;
  const meta = p.meta_data?.find(m => m.key === '_toprix_image_url');
  return meta?.value || '';
}

export function getDiscount(p: WCProduct): number {
  const price   = parseFloat(p.price);
  const regular = parseFloat(p.regular_price);
  if (!regular || !price || price >= regular) return 0;
  return Math.round((regular - price) / regular * 100);
}

export function getBrand(p: WCProduct): string {
  const boutiques = ['mytek', 'spacenet', 'tunisianet', 'topshop'];
  return p.tags.find(t => !boutiques.includes(t.slug))?.name || '';
}

/* ── API calls ──────────────────────────────────────────────────── */
const PER_PAGE = 24;

export const api = {
  products: {
    latest: (limit = 8) =>
      wcFetch<WCProduct[]>('products', { orderby: 'date', order: 'desc', per_page: limit, status: 'publish' }),

    onSale: (limit = 8) =>
      wcFetch<WCProduct[]>('products', { on_sale: 1, orderby: 'date', order: 'desc', per_page: limit, status: 'publish' }),

    byCategory: (categoryId: number, limit = 48) =>
      wcFetch<WCProduct[]>('products', { category: categoryId, per_page: limit, status: 'publish', orderby: 'popularity', order: 'desc' }),

    search: (query: string, limit = 20) =>
      wcFetch<WCProduct[]>('products', { search: query, per_page: limit, status: 'publish' }),

    bySlug: async (slug: string) => {
      // status=publish : un produit masque (brouillon, ex. rupture Shipper) ne doit pas etre accessible par son URL
      const products = await wcFetch<WCProduct[]>('products', { slug: slugPourWc(slug), status: 'publish' });
      return products[0] || null;
    },

    /* ── Paginées (pour /shop) ── */
    latestPaged: (page = 1) =>
      wcFetchPaged<WCProduct[]>('products', { orderby: 'date', order: 'desc', per_page: PER_PAGE, page, status: 'publish' }),

    onSalePaged: (page = 1) =>
      wcFetchPaged<WCProduct[]>('products', { on_sale: 1, orderby: 'date', order: 'desc', per_page: PER_PAGE, page, status: 'publish' }),

    /** Une categorie ou plusieurs (categories fusionnees sous le meme nom francais). */
    byCategoryPaged: (categoryId: number | number[], page = 1) =>
      wcFetchPaged<WCProduct[]>('products', { category: [categoryId].flat().join(','), per_page: PER_PAGE, page, status: 'publish', orderby: 'popularity', order: 'desc' }),

    searchPaged: (query: string, page = 1) =>
      wcFetchPaged<WCProduct[]>('products', { search: query, per_page: PER_PAGE, page, status: 'publish' }),
  },

  categories: {
    /** Toutes les categories non vides, fusionnees par nom francais (une entree par adresse francaise). */
    all: async (): Promise<(WCCategory & { ids: number[]; wcSlugs: string[] })[]> => {
      const brutes: WCCategory[] = [];
      for (let page = 1; page <= 20; page++) {
        const lot = await wcFetchPaged<WCCategory[]>('products/categories', { hide_empty: 1, per_page: 100, page }, 3600);
        brutes.push(...lot.data);
        if (page >= lot.totalPages) break;
      }
      const parAdresse = new Map<string, WCCategory & { ids: number[]; wcSlugs: string[] }>();
      for (const c of brutes.filter(c => c.count > 0).sort((a, b) => b.count - a.count)) {
        const deja = parAdresse.get(c.slug);
        if (deja) { deja.ids.push(c.id); deja.count += c.count; deja.wcSlugs.push(c.wcSlug || ''); }
        else parAdresse.set(c.slug, { ...c, ids: [c.id], wcSlugs: [c.wcSlug || ''] });
      }
      return [...parAdresse.values()];
    },

    /** Les plus grandes categories ; les fourre-tout passent a la fin, "Non classe" est ecarte. */
    top: async (limit = 10) => {
      const cats = (await api.categories.all())
        .filter(c => !PAS_AFFICHEES.includes(c.slug))
        .sort((a, b) => b.count - a.count);
      const rang = (c: WCCategory) => (CATEGORIES_EN_DERNIER.includes(c.name) ? 1 : 0);
      return cats.sort((a, b) => rang(a) - rang(b)).slice(0, limit);
    },

    /** Categorie par adresse francaise, ou par ancienne adresse WooCommerce (ancienne = true). */
    bySlug: async (slug: string): Promise<CategorieTrouvee | null> => {
      const cherche = decoder(slug).toLowerCase();
      const cats = await api.categories.all();
      const fr = cats.find(c => c.slug === cherche);
      if (fr) return { ...fr, ancienne: false };
      // ancienne adresse : comparer aux adresses WooCommerce de chaque categorie fusionnee
      const ancienne = cats.find(c => c.wcSlugs.some(w => w && decoder(w).toLowerCase() === cherche));
      return ancienne ? { ...ancienne, ancienne: true } : null;
    },
  },
};
