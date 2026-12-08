/** Texte et questions-reponses d'une categorie (src/data/textes-categories.json). Rendu serveur. */
import textes from '@/data/textes-categories.json';

export interface TexteCategorie {
  description: string;
  intro: string;
  faq: { q: string; a: string }[];
}

const TEXTES = (textes as { categories: Record<string, TexteCategorie> }).categories;

export function texteCategorie(slug: string): TexteCategorie | undefined {
  let s = slug;
  try { s = decodeURIComponent(slug); } catch {}
  return TEXTES[s.toLowerCase()];
}

const paragraphes = (t: string) => t.split(/\n\s*\n/).map(p => p.trim()).filter(Boolean);

export function IntroCategorie({ texte }: { texte: TexteCategorie }) {
  return <p className="tc-intro">{paragraphes(texte.intro)[0]}</p>;
}

export function SuiteCategorie({ texte, nom }: { texte: TexteCategorie; nom: string }) {
  const suite = paragraphes(texte.intro).slice(1);
  return (
    <section className="tc-suite" aria-label={`À propos : ${nom}`}>
      <style>{`
        .tc-intro { font-size: 14px; line-height: 1.6; color: #444; max-width: 860px; margin: -6px 0 18px; }
        .tc-suite { margin-top: 36px; padding-top: 24px; border-top: 1px solid #eee; max-width: 860px; color: #333; font-size: 15px; line-height: 1.7; }
        .tc-suite h2 { font-size: 20px; font-weight: 800; margin: 0 0 12px; color: #111; }
        .tc-suite h3 { font-size: 15px; font-weight: 700; margin: 0; color: #111; }
        .tc-suite p { margin: 0 0 12px; }
        .tc-faq { margin-top: 20px; }
        .tc-faq details { border: 1px solid #eee; border-radius: 10px; padding: 12px 16px; margin-bottom: 10px; background: #fff; }
        .tc-faq summary { cursor: pointer; list-style: none; }
        .tc-faq summary::-webkit-details-marker { display: none; }
        .tc-faq details p { margin: 10px 0 0; color: #444; }
      `}</style>
      {suite.length > 0 && (
        <>
          <h2>{nom} : bien choisir</h2>
          {suite.map((p, i) => <p key={i}>{p}</p>)}
        </>
      )}
      <div className="tc-faq">
        <h2>Questions fréquentes</h2>
        {texte.faq.map((f, i) => (
          <details key={i} open={i === 0}>
            <summary><h3>{f.q}</h3></summary>
            <p>{f.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

/** Donnees structurees FAQPage. */
export function faqLd(texte: TexteCategorie) {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: texte.faq.map(f => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a },
    })),
  };
}
