/**
 * Nettoyage des descriptions produits a l'affichage.
 *
 * Les descriptions viennent de Shipper et sont souvent ecrites par une IA a
 * partir de la photo : debut de phrase coupe ("s'agit d'un..."), premiere
 * lettre en minuscule, formules de robot ("Voici une description detaillee :",
 * "Le sac presente sur l'image est...").
 *
 * On corrige ici, et non dans WooCommerce : l'import Shipper ne met plus a
 * jour (prix, stock) un produit modifie a la main. Corriger a l'affichage
 * garde les produits synchronises et vaut aussi pour les futurs imports.
 */

const APO = "['’]"; // apostrophe droite ou typographique
const IMAGE = `(?:l${APO}image|la photo)`;

// Debut du texte (apres d'eventuelles balises et espaces)
const DEBUT = '^((?:\\s|&nbsp;|<[^>]+>)*)';

const DEBUTS_COUPES: [RegExp, string][] = [
  // "semble s'agir de" / "s'agit probablement de" : formule hesitante de robot
  [new RegExp(`${DEBUT}(?:il\\s+)?semble\\s+s${APO}agir\\s+`, 'i'), "$1Il s'agit "],
  [new RegExp(`${DEBUT}s${APO}agit\\s+probablement\\s+`, 'i'), "$1Il s'agit "],
  [new RegExp(`${DEBUT}s${APO}agit\\s+`, 'i'), "$1Il s'agit "],
  [new RegExp(`${DEBUT}produit\\s+est\\s+`, 'i'), '$1Ce produit est '],
  [new RegExp(`${DEBUT}image\\s+montre\\s+`, 'i'), "$1Il s'agit de "],
  [new RegExp(`${DEBUT}est\\s+(le|la|un|une)\\s+`, 'i'), "$1C'est $2 "],
];

const FORMULES: [RegExp, string][] = [
  // "Voici une description detaillee de ses caracteristiques principales :" -> supprime.
  // Liste fermee de formules : on n'efface jamais jusqu'a un ":" lointain (vrai contenu).
  [new RegExp(
    'Voici\\s+(?:une|la)\\s+description(?:\\s+d[ée]taill[ée]e)?'
    + '(?:\\s+(?:de\\s+ses\\s+caract[ée]ristiques(?:\\s+principales)?(?:\\s+et\\s+avantages)?(?:,\\s*bas[ée]e\\s+sur\\s+les\\s+informations[^:<.]{0,80})?'
    + '|du\\s+produit'
    + '|des\\s+[ée]l[ée]ments\\s+visibles\\s+dans\\s+ce\\s+kit'
    + '|qui\\s+met\\s+en\\s+avant\\s+ses\\s+caract[ée]ristiques\\s+pour\\s+la\\s+vente'
    + '|pour\\s+le\\s+produit\\s+["“«][^"”»<]{1,80}["”»]'
    + '|bas[ée]e\\s+sur\\s+le\\s+produit\\s+[\\wÀ-ÿ’\'-]{1,40}))?'
    + '\\s*:?\\s*', 'gi'), ''],
  // "Description detaillee :" isole
  [/(^|[>.!?]\s*)Description\s+d[ée]taill[ée]e\s*(?:du produit\s*)?:\s*/gi, '$1'],
  // "Il semble s'agir d'un" -> "Il s'agit d'un"
  [new RegExp(`Il\\s+semble\\s+s${APO}agir\\s+`, 'gi'), "Il s'agit "],
  // "L'image montre un..." / "La photo montre une..." en debut de phrase
  [new RegExp(`(^|[>.!?]\\s*)(?:L${APO}image|La photo)\\s+montre\\s+`, 'g'), "$1Il s'agit de "],
  // "Le sac presente sur l'image est" -> "Le sac est"
  [new RegExp(`\\s+(?:présentée?s?|presentee?s?|illustrée?s?|montrée?s?)\\s+(?:sur|dans)\\s+${IMAGE}`, 'gi'), ''],
  // "Le pantalon sur la photo est" -> "Le pantalon est"
  [new RegExp(`\\s+(?:sur|dans)\\s+${IMAGE}(?=\\s+(?:est|sont|fait|semble|semblent|a|ont)\\b)`, 'gi'), ''],
  // "(visible sur l'image)", "(non visibles sur l'image)", "(comme sur la photo)"
  [new RegExp(`\\s*\\((?:non\\s+)?(?:visibles?|comme|tel(?:le)?s?\\s+que)?\\s*(?:sur|dans)\\s+${IMAGE}\\)`, 'gi'), ''],
  // ", comme on le voit sur l'image," -> ""
  [new RegExp(`,?\\s*comme\\s+(?:on\\s+le\\s+voit|visible|illustré|le\\s+montre)\\s+(?:sur|dans)\\s+${IMAGE}`, 'gi'), ''],
];

/** Corrige une description HTML de produit (voir l'en-tete du fichier). */
export function nettoyerDescription(html: string | undefined): string {
  let s = html || '';
  if (!s) return s;
  for (const [rx, rep] of DEBUTS_COUPES) {
    if (rx.test(s)) { s = s.replace(rx, rep); break; }
  }
  for (const [rx, rep] of FORMULES) s = s.replace(rx, rep);
  // "de un" -> "d'un", "de le" -> "du"... apres "Il s'agit de"
  s = s
    .replace(/Il s'agit de (un|une)\b/g, "Il s'agit d'$1")
    .replace(/Il s'agit de le\b/g, "Il s'agit du")
    .replace(/Il s'agit de les\b/g, "Il s'agit des")
    .replace(/Il s'agit de des\b/g, "Il s'agit de");
  // Premiere lettre en majuscule
  s = s.replace(new RegExp(`${DEBUT}([a-zà-ÿ])`), (_, pre: string, c: string) => pre + c.toUpperCase());
  return s;
}

/** Marque ecrite explicitement dans la description ("Marque : Moulinex"), sinon ''. */
export function marqueDepuisTexte(texte: string): string {
  const m = texte.match(/\bMarque\s*:\s*([A-Z0-9][\w&'.\- ]{1,30}?)(?=\s*(?:[.,;|•]|Mod[eè]le|Type|Couleur|Mat[ée]riau|R[ée]f|Contenu|Caract|Dimensions|Taille|Puissance|$))/);
  if (!m) return '';
  const mots = m[1].trim().split(/\s+/);
  // "Sokany SK-DD-1805" -> "Sokany" : une reference de modele n'est pas une marque
  return (mots.length > 1 && mots.slice(1).some(w => /\d/.test(w)) ? mots[0] : mots.slice(0, 3).join(' '));
}

/** Sigles laisses en majuscules quand un nom TOUT EN MAJUSCULES est remis en minuscules. */
const SIGLES = new Set(['GSM', 'USB', 'LED', 'TV', 'HD', 'HP', 'PC', 'WIFI', 'UV', 'IP', 'DVD', 'CD', 'SD', 'GPS', 'LCD', 'ABS', 'PVC', 'XL', 'XXL', 'XS', 'RGB', 'HDMI', 'TNT', 'AC', 'DC', 'PSG', 'BMW', 'VTT', 'PS4', 'PS5', 'MDF', 'LG']);

/** Nom ecrit TOUT EN MAJUSCULES -> "Nom en minuscules" (les references comme XG-500 et les sigles restent). */
export function casseNom(nom: string): string {
  const lettres = nom.match(/\p{L}/gu) || [];
  const majuscules = lettres.filter(c => c !== c.toLowerCase()).length;
  if (lettres.length < 8 || majuscules / lettres.length < 0.8) return nom;
  const s = nom.split(/(\s+)/).map(m => {
    const nu = m.replace(/[^\p{L}\d]/gu, '');
    return /\d/.test(m) || SIGLES.has(nu) ? m : m.toLowerCase();
  }).join('');
  return s.charAt(0).toUpperCase() + s.slice(1);
}
