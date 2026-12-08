export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://shop.toprix.tn';

const ENTITES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/** Decode les entites HTML (&amp;, &#8211;, &#x27;...) que WooCommerce laisse dans les noms.
 * Sans ca, React les reechappe et la page affiche "&amp;amp;". */
export function decodeEntities(text: string | undefined): string {
  return (text || '')
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITES[n.toLowerCase()] ?? m);
}

/** HTML WooCommerce -> texte simple (descriptions des balises meta et des donnees structurees). */
export function stripHtml(html: string | undefined, max = 500): string {
  return decodeEntities((html || '').replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

/** Fil d'Ariane au format schema.org. `path` vide pour la page courante sans lien. */
export function breadcrumbLd(items: { name: string; path: string }[]) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: it.name,
      item: `${SITE_URL}${it.path}`,
    })),
  };
}

/** JSON.stringify pour injection dans un <script> : echappe '<' pour qu'un nom
 * ou une description contenant "</script>" ne puisse jamais casser le tag et
 * injecter du HTML/JS (XSS). \u003c reste un JSON valide identique une fois
 * reparse. */
export function toJsonLdScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

const SUFFIXE_TITRE = ' — shop.toprix.tn';
const TITRE_MAX = 60;

/** Titre de page (balise <title>) d'au plus 60 caracteres, pour ne pas etre coupe dans Google :
 * le nom du site n'est ajoute que s'il tient ; un nom trop long est coupe a la fin d'un mot. */
export function titrePage(nom: string, complement = ''): string {
  const base = `${nom}${complement}`.replace(/\s+/g, ' ').trim();
  if (base.length + SUFFIXE_TITRE.length <= TITRE_MAX) return base + SUFFIXE_TITRE;
  if (base.length <= TITRE_MAX) return base;
  let coupe = base.slice(0, TITRE_MAX + 1).replace(/\s+\S*$/, '');
  // ne pas finir sur un petit mot ("de", "avec"...) ni sur une ponctuation
  const FIN = /[\s,;:–—+&-]+$|\s+(de|du|des|d'|la|le|les|l'|et|à|a|avec|pour|en|au|aux|sur|par|sans|ou|un|une)$/i;
  while (FIN.test(coupe)) coupe = coupe.replace(FIN, '');
  return coupe;
}
