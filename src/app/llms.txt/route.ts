import { api } from '@/lib/woocommerce';
import { SITE_URL } from '@/lib/seo';

export const revalidate = 86400; // 1 jour

/** Presentation du site pour les assistants IA (https://llmstxt.org). */
export async function GET() {
  const categories = await api.categories.top(30).catch(() => []);
  const liste = categories
    .map(c => `- [${c.name}](${SITE_URL}/categorie/${encodeURIComponent(c.slug)})`)
    .join('\n');

  const texte = `# shop.toprix.tn

> Boutique en ligne tunisienne : maison, cuisine, électroménager, électronique, mode, accessoires et articles du quotidien. Livraison partout en Tunisie pour 10 TND, paiement à la livraison (en espèces), prix en dinars tunisiens (TND).

## L'essentiel

- Pays servi : Tunisie uniquement (les 24 gouvernorats).
- Livraison : 10 TND par commande ; Grand Tunis en 24 à 48 h, autres régions en 2 à 5 jours.
- Paiement : à la livraison, en espèces.
- Retours : produit non conforme à signaler sous 48 heures ; retour pour changement d'avis sous 7 jours, produit neuf et non ouvert, frais de retour à la charge du client.
- Contact : contact@toprix.tn, formulaire en ligne ou Messenger.
- Langue du site : français.

## Pages utiles

- [Accueil](${SITE_URL}/)
- [Tous les produits](${SITE_URL}/shop)
- [Livraison](${SITE_URL}/livraison) : délais par région et tarifs
- [Retours](${SITE_URL}/retours) : conditions et démarches
- [Suivi de commande](${SITE_URL}/suivi-commande)
- [Contact](${SITE_URL}/contact)
- [À propos](${SITE_URL}/a-propos)
- [Confidentialité](${SITE_URL}/confidentialite)

## Principales catégories

${liste}

## Pour aller plus loin

- [Plan du site](${SITE_URL}/sitemap.xml) : toutes les pages produits et catégories.
`;

  return new Response(texte, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, stale-while-revalidate=600',
    },
  });
}
