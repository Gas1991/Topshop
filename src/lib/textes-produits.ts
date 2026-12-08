/**
 * Textes de remplacement des produits, appliques a l'affichage (WooCommerce n'est pas modifie,
 * sinon l'import Shipper considererait ces produits comme proteges).
 * Donnees : src/data/textes-produits.json (id WooCommerce -> nom, description, slug, sansMarque).
 */
import donnees from '@/data/textes-produits.json';

export interface TexteProduit {
  nom?: string;
  description?: string;
  /** Nouvelle adresse /produit/<slug> ; l'ancienne adresse WooCommerce y renvoie. */
  slug?: string;
  /** Produit qui citait une grande marque : ne pas afficher de marque. */
  sansMarque?: boolean;
  /** Adresse WooCommerce d'origine (pour retrouver le produit depuis la nouvelle adresse). */
  wcSlug?: string;
  /** Meme produit qu'un autre, vendu deux fois : adresse de la page de reference.
   * La copie reste en vente ; Google est renvoye vers la reference et la copie sort du plan du site. */
  reference?: string;
}

const TEXTES: Record<string, TexteProduit> = (donnees as { produits: Record<string, TexteProduit> }).produits;

function decoder(s: string): string {
  try { return decodeURIComponent(s); } catch { return s; }
}
const cle = (s: string) => decoder(s).toLowerCase();

/** nouvelle adresse -> adresse WooCommerce ; adresse WooCommerce -> nouvelle adresse */
const VERS_WC = new Map<string, string>();
const VERS_NOUVEAU = new Map<string, string>();
for (const t of Object.values(TEXTES)) {
  if (t.slug && t.wcSlug) {
    VERS_WC.set(cle(t.slug), t.wcSlug);
    VERS_NOUVEAU.set(cle(t.wcSlug), t.slug);
  }
}

export function texteProduit(id: number | string): TexteProduit | undefined {
  return TEXTES[String(id)];
}

/** Adresse de la page de reference si ce produit est la copie d'un autre, sinon undefined. */
export function referenceProduit(id: number | string): string | undefined {
  return TEXTES[String(id)]?.reference;
}

/** Adresse affichee d'un produit (nouvelle si elle existe). */
export function slugAffiche(id: number | string, wcSlug: string): string {
  return TEXTES[String(id)]?.slug || wcSlug;
}

/** Adresse WooCommerce a interroger pour une adresse du site. */
export function slugPourWc(slug: string): string {
  return VERS_WC.get(cle(slug)) ?? slug;
}

/** Nouvelle adresse d'un produit dont on connait l'adresse WooCommerce (sinon l'adresse telle quelle). */
export function slugNouveau(wcSlug: string): string {
  return VERS_NOUVEAU.get(cle(wcSlug)) ?? wcSlug;
}

/** Description en texte simple -> HTML (paragraphes, lignes "- " en liste). */
export function texteVersHtml(texte: string): string {
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const blocs: string[] = [];
  let liste: string[] = [];
  const fermer = () => { if (liste.length) { blocs.push(`<ul>${liste.map(l => `<li>${esc(l)}</li>`).join('')}</ul>`); liste = []; } };
  for (const ligne of texte.split('\n').map(l => l.trim()).filter(Boolean)) {
    if (ligne.startsWith('- ')) liste.push(ligne.slice(2));
    else { fermer(); blocs.push(`<p>${esc(ligne)}</p>`); }
  }
  fermer();
  return blocs.join('');
}
