import { NextRequest, NextResponse } from 'next/server';
import {
  SMTP_OK, ADMIN_EMAIL, emailOk, resetLinkOk, envoyer, limite,
  htmlContact, htmlPasswordReset,
} from '@/lib/emails';

/**
 * Seule route d'email appelable depuis le navigateur, pour deux cas seulement :
 *  - contact        : le message part uniquement vers la boutique ;
 *  - password_reset : texte fixe, seul un lien du site est accepte.
 * Les emails de commande, de suivi et de bienvenue partent du serveur
 * (api/orders, api/webhook/wc-order, api/register) et ne passent plus par ici.
 * Nombre d'envois limite par adresse IP et par destinataire.
 */

const HEURE = 60 * 60 * 1000;

function ip(req: NextRequest): string {
  return req.headers.get('cf-connecting-ip')
    || req.headers.get('x-forwarded-for')?.split(',')[0].trim()
    || req.headers.get('x-real-ip')
    || 'inconnue';
}

function ligne(v: unknown, max: number): string {
  return String(v ?? '').replace(/[\r\n]+/g, ' ').slice(0, max);
}

const TROP = () => NextResponse.json({ error: 'Trop de demandes, réessayez plus tard' }, { status: 429 });

export async function POST(req: NextRequest) {
  if (!SMTP_OK) {
    console.error('[send-email] SMTP not configured — set SMTP_USER and SMTP_PASSWORD env vars');
    return NextResponse.json({ error: 'SMTP not configured' }, { status: 503 });
  }

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return NextResponse.json({ error: 'Invalid body' }, { status: 400 }); }
  const qui = ip(req);

  try {
    if (body.type === 'contact') {
      const email = body.email;
      if (!emailOk(email)) return NextResponse.json({ error: 'Invalid email' }, { status: 400 });
      if (!limite(`contact:${qui}`, 5, HEURE)) return TROP();
      const p = {
        type: 'contact' as const,
        name: ligne(body.name, 100), email,
        subject: ligne(body.subject, 150), message: String(body.message ?? '').slice(0, 5000),
      };
      await envoyer(ADMIN_EMAIL, `📩 [Contact] ${ligne(p.subject, 80)} — ${ligne(p.name, 60)}`, htmlContact(p), email);
      return NextResponse.json({ ok: true });
    }

    if (body.type === 'password_reset') {
      const to = body.to;
      if (!emailOk(to)) return NextResponse.json({ error: 'Invalid email' }, { status: 400 });
      if (!resetLinkOk(body.resetLink)) return NextResponse.json({ error: 'Invalid reset link' }, { status: 400 });
      if (!limite(`reset-ip:${qui}`, 5, HEURE) || !limite(`reset-to:${to.toLowerCase()}`, 3, HEURE)) return TROP();
      await envoyer(to, '🔒 Réinitialisation de votre mot de passe — shop.toprix.tn',
        htmlPasswordReset({ type: 'password_reset', to, resetLink: body.resetLink }));
      return NextResponse.json({ ok: true });
    }

    return NextResponse.json({ error: 'Unknown type' }, { status: 400 });
  } catch (err) {
    console.error('[send-email] error:', err instanceof Error ? err.message : String(err));
    return NextResponse.json({ error: 'Email send failed' }, { status: 500 });
  }
}
