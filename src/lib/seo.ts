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

/* ── Description courte (balise meta description) ──────────────────────────── */

const FIN_LONGUE = ' Livraison partout en Tunisie, paiement à la livraison.';
const FIN_COURTE = ' Paiement à la livraison en Tunisie.';
const FIN_TRES_LONGUE = ' Livraison partout en Tunisie, paiement à la livraison, retour sous 7 jours.';
const MAX_COURTE = 155;
/** Morceaux qui ne disent rien du produit (titres de rubrique, phrases de robot). */
const MORCEAU_VIDE = /^(caract[ée]ristiques|description|d[ée]tails|sp[ée]cifications|points forts|avantages|contenu|info(rmation)?s?)( [\p{L} ]{0,30})?\s*:?$/iu;
const ROBOT = /(sur l'image|pr[ée]sent[ée]e? (sur|dans) (la|cette) (photo|image)|voici une description|semble s'agir|je ne peux|en tant qu'ia|^(remarque|note|attention|nb)\s*:)/i;

/** Debut de phrase colle a un titre sans ponctuation ("... de Protection Sécurisez votre maison"). */
const DEBUT_COLLE = /(?<=[\p{Ll}\d)])\s+(?=(?:Découvrez|Sécurisez|Équipez|Gardez|Offrez|Profitez|Ajoutez|Transformez|Facilitez|Simplifiez|Cette|Ce|Cet|Ces|Notre|Nos|Grâce|Idéale?|Parfaite?|Conçue?|Fabriquée?|Une?|Il|Elle|Les|La|Le)\s)|(?<=\p{Lu}{2,}\d*)\s+(?=\p{Lu}\p{Ll})/u;
const ANGLAIS = /\b(the|your|with|and|for|this|keeps?|perfect|easy|to|of|is|are|you|it|designed)\b/gi;
const mots = (t: string) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').match(/[a-z0-9]+/g) ?? [];

/** Morceau a ecarter : titre qui repete le nom, anglais, ou tout en majuscules. */
function inutile(s: string, nomMots: Set<string>): boolean {
  if (MORCEAU_VIDE.test(s) || ROBOT.test(s)) return true;
  const m = mots(s);
  if (m.length && m.length <= 14 && m.filter(w => nomMots.has(w)).length / m.length >= 0.75) return true;
  if ((s.match(ANGLAIS) ?? []).length >= 2) return true;
  const lettres = s.match(/\p{L}/gu) ?? [];
  return lettres.length >= 12 && lettres.filter(c => c !== c.toLowerCase()).length / lettres.length > 0.6;
}

/** Texte qui ressemble a un titre : court, Mots En Majuscules, ou surtout les mots du nom. */
function titre(s: string, nomMots: Set<string>): boolean {
  const longs = s.split(/\s+/).filter(w => /\p{L}{3,}/u.test(w));
  if (!longs.length) return true;
  const maj = longs.filter(w => /^\p{Lu}/u.test(w)).length / longs.length;
  const m = mots(s);
  return s.length < 45 || maj >= 0.5 || m.filter(w => nomMots.has(w)).length / m.length >= 0.6;
}

/** HTML -> morceaux de texte (phrases et lignes de liste), chacun termine par un point. */
function morceaux(html: string, nom: string): string[] {
  const nomMots = new Set(mots(nom));
  const texte = decodeEntities(html
    .replace(/<\s*br\s*\/?>/gi, '\n')
    .replace(/<\/(p|li|h[1-6]|div|tr)>/gi, '\n')
    .replace(/<[^>]*>/g, ' '));
  const out: string[] = [];
  const nomBas = nom.toLowerCase().replace(/[\s.]+$/, '');
  for (const ligne of texte.replace(/\p{Extended_Pictographic}️?/gu, ' ').split('\n')) {
    let l = ligne.replace(/\s+/g, ' ').replace(/^[-•*–\s]+/, '').trim();
    // ligne qui commence par le nom du produit puis du texte : le nom est deja dans le titre
    if (l.toLowerCase().startsWith(nomBas)) {
      const reste = l.slice(nomBas.length).replace(/^[\s:–—|,.-]+/, '');
      if (reste.length > 30 && /^\p{Lu}/u.test(reste)) l = reste;
    }
    l = l.replace(/\[\s*\d+\s*\]/g, ' ').replace(/\s+/g, ' ').trim();
    if (l.length < 4) continue;
    // une ligne peut contenir plusieurs phrases, ou un titre colle a la premiere phrase (titre ecarte)
    for (const phrase of l.split(/(?<=[.!?])\s+(?=[A-ZÀ-Ý0-9])/u)) for (const [i, p] of phrase.split(DEBUT_COLLE).entries()) {
      if (i === 0 && DEBUT_COLLE.test(phrase) && !/[.!?]$/.test(p.trim()) && titre(p, nomMots)) continue;
      if (mots(p).length < 2) continue;
      const s = p.trim().replace(/\s+([,.!?;:])/g, (_, c: string) => (c === ':' || c === ';' ? ` ${c}` : c));
      if (s.length < 4 || inutile(s, nomMots)) continue;
      const propre = s.replace(/[\s,;:–-]+$/, '');
      out.push(/[.!?…]$/.test(propre) ? propre : propre + '.');
    }
  }
  return out;
}

/** Coupe une phrase trop longue a une virgule (sinon entre deux mots), sans couper de mot. */
function raccourcir(s: string, max: number): string {
  if (s.length <= max) return s;
  const bout = s.slice(0, max);
  const virgule = Math.max(bout.lastIndexOf(', '), bout.lastIndexOf('; '), bout.lastIndexOf(' : '));
  if (virgule >= max * 0.55) return bout.slice(0, virgule).replace(/[\s,;:]+$/, '') + '.';
  const espace = bout.slice(0, max - 1).lastIndexOf(' ');
  return bout.slice(0, espace > 0 ? espace : max - 1).replace(/[\s,;:.]+$/, '') + '…';
}

/**
 * Phrase de 155 caracteres au plus pour Google : les premieres phrases entieres de la description,
 * puis une fin sur la livraison et le paiement. Aucun mot n'est coupe.
 */
export function descriptionCourte(nom: string, html: string | undefined): string {
  const parts = morceaux(html || '', nom);
  let coeur = '';
  for (const p of parts) {
    const essai = coeur ? `${coeur} ${p}` : p;
    if (essai.length + FIN_COURTE.length > MAX_COURTE) break;
    coeur = essai;
  }
  if (!coeur && parts.length) {
    coeur = parts[0].length <= MAX_COURTE ? parts[0] : raccourcir(parts[0], MAX_COURTE - FIN_COURTE.length);
  }
  if (!coeur) coeur = `${nom.replace(/[\s.]+$/, '')} : commandez en ligne sur shop.toprix.tn.`;
  for (const fin of [FIN_TRES_LONGUE, FIN_LONGUE, FIN_COURTE, '']) {
    if (coeur.length + fin.length <= MAX_COURTE) return coeur + fin;
  }
  return coeur;
}
