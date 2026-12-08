import { api, getProductImage, getBrand } from '@/lib/woocommerce';
import { notFound, permanentRedirect } from 'next/navigation';
import ProductPageClient from '@/components/ProductPageClient';
import JsonLd from '@/components/JsonLd';
import { SITE_URL, stripHtml, breadcrumbLd, titrePage, descriptionCourte } from '@/lib/seo';
import { marqueDepuisTexte } from '@/lib/textes';
import redirections from '@/data/redirections-produits.json';
import { slugNouveau, referenceProduit } from '@/lib/textes-produits';

export const revalidate = 86400; // 1 jour, vide par le webhook wc-product

const RENVOIS: Record<string, string> = redirections.produits;

/** Adresse d'un doublon retire -> adresse du produit garde (slug tel que WooCommerce l'ecrit, ou decode). */
function renvoi(slug: string): string | undefined {
  let decode = slug;
  try { decode = decodeURIComponent(slug); } catch {}
  const cible = RENVOIS[slug] ?? RENVOIS[encodeURIComponent(decode).toLowerCase()] ?? RENVOIS[decode];
  return cible ? slugNouveau(cible) : undefined;
}

/** Meme adresse, quelle que soit l'ecriture (encodee ou non, majuscules). */
function memeAdresse(a: string, b: string): boolean {
  const d = (s: string) => { try { return decodeURIComponent(s).toLowerCase(); } catch { return s.toLowerCase(); } };
  return d(a) === d(b);
}

/** Livraison 10 TND partout en Tunisie, 1 a 5 jours (voir /livraison). */
const LIVRAISON_LD = {
  '@type': 'OfferShippingDetails',
  shippingRate: { '@type': 'MonetaryAmount', value: '10.000', currency: 'TND' },
  shippingDestination: { '@type': 'DefinedRegion', addressCountry: 'TN' },
  deliveryTime: {
    '@type': 'ShippingDeliveryTime',
    handlingTime: { '@type': 'QuantitativeValue', minValue: 0, maxValue: 1, unitCode: 'DAY' },
    transitTime: { '@type': 'QuantitativeValue', minValue: 1, maxValue: 5, unitCode: 'DAY' },
  },
};

/** Retour sous 7 jours (changement d'avis, frais a la charge du client) — voir /retours. */
const RETOURS_LD = {
  '@type': 'MerchantReturnPolicy',
  applicableCountry: 'TN',
  returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
  merchantReturnDays: 7,
  returnMethod: 'https://schema.org/ReturnByMail',
  returnFees: 'https://schema.org/ReturnFeesCustomerResponsibility',
  merchantReturnLink: `${SITE_URL}/retours`,
};

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await api.products.bySlug(slug).catch(() => null);
  if (!product) return {};
  const image = getProductImage(product);
  // copie d'un autre produit : Google est renvoye vers la page de reference
  const canonical = `${SITE_URL}/produit/${referenceProduit(product.id) ?? product.slug}`;
  return {
    title: titrePage(product.name),
    // phrase entiere de 155 caracteres au plus (jamais de mot coupe), fabriquee depuis le texte du produit
    description: descriptionCourte(product.name, product.short_description || product.description),
    alternates: { canonical },
    openGraph: {
      title: product.name,
      description: `${product.name} à ${parseFloat(product.price).toFixed(3)} TND — shop.toprix.tn`,
      url: canonical,
      ...(image ? { images: [{ url: image }] } : {}),
    },
  };
}

export default async function ProductPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const product = await api.products.bySlug(slug).catch(() => null);
  if (!product) {
    const cible = renvoi(slug);
    if (cible) permanentRedirect(`/produit/${cible}`);
    notFound();
  }
  // ancienne adresse d'un produit renomme (textes-produits) -> nouvelle adresse
  if (!memeAdresse(slug, product.slug)) permanentRedirect(`/produit/${product.slug}`);

  const category = product.categories[0];
  const similar = category
    ? (await api.products.byCategory(category.id, 7).catch(() => []))
        .filter(p => p.id !== product.id)
        .slice(0, 6)
    : [];

  const image = getProductImage(product);
  const price = parseFloat(product.price) || 0;
  const regular = parseFloat(product.regular_price) || price;
  const brand = getBrand(product) || marqueDepuisTexte(stripHtml(product.description, 5000));
  const rating = parseFloat(product.average_rating) || 0;

  const canonical = `${SITE_URL}/produit/${product.slug}`;

  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    ...(image ? { image: [image] } : {}),
    description: stripHtml(product.description || product.short_description) || product.name,
    ...(product.sku ? { sku: product.sku } : {}),
    ...(brand ? { brand: { '@type': 'Brand', name: brand } } : {}),
    offers: {
      '@type': 'Offer',
      url: canonical,
      priceCurrency: 'TND',
      price: price.toFixed(3),
      ...(regular > price ? { priceValidUntil: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0] } : {}),
      availability: product.stock_status === 'instock'
        ? 'https://schema.org/InStock'
        : 'https://schema.org/OutOfStock',
      seller: { '@type': 'Organization', name: 'shop.toprix.tn' },
      shippingDetails: LIVRAISON_LD,
      hasMerchantReturnPolicy: RETOURS_LD,
    },
    ...(rating > 0 && product.rating_count > 0 ? {
      aggregateRating: {
        '@type': 'AggregateRating',
        ratingValue: rating.toFixed(1),
        reviewCount: product.rating_count,
      },
    } : {}),
  };

  const fil = breadcrumbLd([
    { name: 'Accueil', path: '/' },
    { name: 'Boutique', path: '/shop' },
    ...(category ? [{ name: category.name, path: `/categorie/${category.slug}` }] : []),
    { name: product.name, path: `/produit/${product.slug}` },
  ]);

  return (
    <>
      <JsonLd data={jsonLd} />
      <JsonLd data={fil} />
      <ProductPageClient product={product} similar={similar} />
    </>
  );
}
