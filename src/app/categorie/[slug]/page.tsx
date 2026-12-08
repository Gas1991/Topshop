import { api } from '@/lib/woocommerce';
import ShopClient from '@/components/ShopClient';
import { Suspense } from 'react';
import { notFound, permanentRedirect } from 'next/navigation';
import JsonLd from '@/components/JsonLd';
import { breadcrumbLd, SITE_URL, titrePage } from '@/lib/seo';
import { texteCategorie, IntroCategorie, SuiteCategorie, faqLd } from '@/components/TexteCategorie';

export const revalidate = 86400; // 1 jour, vide par le webhook wc-product

export async function generateStaticParams() {
  const categories = await api.categories.top(50).catch(() => []);
  return categories.map(c => ({ slug: c.slug }));
}

export async function generateMetadata({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { slug } = await params;
  const page = Math.max(1, parseInt((await searchParams).page || '1', 10));
  const category = await api.categories.bySlug(slug).catch(() => null);
  if (!category || category.ancienne) return {};
  return {
    title: titrePage(category.name, page > 1 ? ` — page ${page}` : ''),
    description: texteCategorie(category.slug)?.description
      ?? `Découvrez nos produits ${category.name} en Tunisie. Livraison partout dans le pays, paiement à la livraison.`,
    alternates: { canonical: `/categorie/${category.slug}${page > 1 ? `?page=${page}` : ''}` },
  };
}

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ page?: string }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const currentPage = Math.max(1, parseInt(sp.page || '1', 10));

  const [categories, category] = await Promise.all([
    api.categories.top(20).catch(() => []),
    api.categories.bySlug(slug).catch(() => null),
  ]);

  if (!category) notFound();
  // ancienne adresse WooCommerce (souvent en arabe) -> adresse francaise, renvoi definitif (308)
  if (category.ancienne) {
    permanentRedirect(`/categorie/${encodeURIComponent(category.slug)}${currentPage > 1 ? `?page=${currentPage}` : ''}`);
  }

  const { data: products, total, totalPages } = await api.products
    .byCategoryPaged(category.ids, currentPage)
    .catch(() => ({ data: [], total: 0, totalPages: 1 }));

  // texte de la categorie : seulement en page 1 (pas de texte repete sur les pages suivantes)
  const texte = currentPage === 1 ? texteCategorie(category.slug) : undefined;

  return (
    <Suspense>
      {texte && <JsonLd data={faqLd(texte)} />}
      <JsonLd data={breadcrumbLd([
        { name: 'Accueil', path: '/' },
        { name: 'Boutique', path: '/shop' },
        { name: category.name, path: `/categorie/${slug}` },
      ])} />
      {products.length > 0 && (
        <JsonLd data={{
          '@context': 'https://schema.org',
          '@type': 'ItemList',
          name: category.name,
          numberOfItems: total,
          itemListElement: products.map((p, i) => ({
            '@type': 'ListItem',
            position: (currentPage - 1) * 24 + i + 1, // 24 produits par page (PER_PAGE, lib/woocommerce)
            url: `${SITE_URL}/produit/${p.slug}`,
            name: p.name,
          })),
        }} />
      )}
      <ShopClient
        products={products}
        categories={categories}
        title={category.name}
        total={total}
        currentPage={currentPage}
        totalPages={totalPages}
        baseUrl={`/categorie/${slug}`}
        activeCat={slug}
        intro={texte && <IntroCategorie texte={texte} />}
        apres={texte && <SuiteCategorie texte={texte} nom={category.name} />}
      />
    </Suspense>
  );
}
