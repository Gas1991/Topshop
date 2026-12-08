/**
 * Emails du site (serveur uniquement).
 * Les emails de commande, de suivi et de bienvenue partent d'ici, depuis le serveur,
 * avec les donnees de WooCommerce : le navigateur ne peut plus les declencher.
 */
import nodemailer from 'nodemailer';

const transporter = nodemailer.createTransport({
  host:   process.env.SMTP_HOST   || 'mail3.serv00.com',
  port:   parseInt(process.env.SMTP_PORT || '587'),
  secure: false,
  auth: {
    user: process.env.SMTP_USER     || '',
    pass: process.env.SMTP_PASSWORD || '',
  },
  tls: { rejectUnauthorized: false },
});

const SITE = process.env.NEXT_PUBLIC_SITE_URL || 'https://shop.toprix.tn';
const FROM = process.env.SMTP_FROM || 'shop.toprix.tn <toprix@oven-cleaner.serv00.net>';
const YEAR = new Date().getFullYear();

/* ── Securite : tout ce qui vient du navigateur est du texte, jamais du HTML ── */
const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Echappe une valeur avant de l'inserer dans le HTML de l'email. */
function esc(v: unknown): string {
  return String(v ?? '').replace(/[&<>"']/g, c => ESC[c]);
}
/** Montant ou quantite : un nombre, sinon 0. */
function num(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}
/** Texte sur une ligne pour le sujet de l'email. */
function ligne(v: unknown, max = 120): string {
  return String(v ?? '').replace(/[\r\n]+/g, ' ').slice(0, max);
}
const EMAIL_RX = /^[^\s@<>"',;]+@[^\s@<>"',;]+\.[^\s@<>"',;]+$/;
export function emailOk(v: unknown): v is string {
  return typeof v === 'string' && v.length <= 200 && EMAIL_RX.test(v);
}
/** Seul le lien fabrique par le site (src/lib/auth.tsx) est accepte : pas de lien vers un autre site. */
const RESET_PREFIX = `${SITE}/account/reset-password?token=`;
export function resetLinkOk(v: unknown): v is string {
  return typeof v === 'string' && v.startsWith(RESET_PREFIX) && /^[0-9a-f]{48}$/.test(v.slice(RESET_PREFIX.length));
}

/* ── Shared layout wrappers ─────────────────────────────────────── */
function wrap(content: string) {
  return `<!DOCTYPE html><html lang="fr">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#F8F9FA;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;">
<table width="100%" cellpadding="0" cellspacing="0" style="background:#F8F9FA;padding:32px 16px;">
<tr><td align="center">
<table width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;">

<!-- Header -->
<tr><td style="background:#FFB800;border-radius:14px 14px 0 0;padding:24px 32px;text-align:center;">
  <div style="font-size:26px;font-weight:900;color:#111;">shop.toprix.tn</div>
  <div style="font-size:12px;color:#5a3e00;margin-top:3px;">Votre boutique high-tech en Tunisie</div>
</td></tr>

<!-- Body -->
<tr><td style="background:#fff;padding:32px;">
  ${content}
</td></tr>

<!-- Footer -->
<tr><td style="background:#F8F9FA;border-radius:0 0 14px 14px;padding:18px 32px;text-align:center;border-top:1px solid #ececec;">
  <p style="font-size:12px;color:#aaa;margin:0;">© ${YEAR} shop.toprix.tn — Tous droits réservés</p>
  <p style="font-size:12px;color:#aaa;margin:5px 0 0;">
    <a href="${SITE}/contact" style="color:#FFB800;text-decoration:none;">Contact</a> ·
    <a href="${SITE}/livraison" style="color:#FFB800;text-decoration:none;">Livraison</a> ·
    <a href="${SITE}/retours" style="color:#FFB800;text-decoration:none;">Retours</a>
  </p>
</td></tr>

</table></td></tr></table>
</body></html>`;
}

function btn(href: string, label: string) {
  return `<div style="text-align:center;margin-top:24px;">
    <a href="${href}" style="display:inline-block;background:#FFB800;color:#111;font-weight:800;padding:14px 32px;border-radius:10px;text-decoration:none;font-size:15px;">${label}</a>
  </div>`;
}

/* ── Template: order_confirmation ───────────────────────────────── */
export interface OrderItem { name: string; qty: number; price: number; img: string; }
export interface OrderConfirmPayload {
  type?: 'order_confirmation';
  to: string; orderId: string; prenom: string; nom: string; tel: string;
  governorat: string; delegation: string; localite?: string; rue: string;
  items: OrderItem[]; subtotal: number; delivery: number; discount: number; total: number;
}

export function htmlOrderConfirmation(p: OrderConfirmPayload): string {
  const items = Array.isArray(p.items) ? p.items.slice(0, 50) : [];
  const rows = items.map(i => `
    <tr>
      <td style="padding:10px 16px;border-bottom:1px solid #f3f3f3;font-size:14px;color:#111;">${esc(i.name)} <span style="color:#888;">× ${num(i.qty)}</span></td>
      <td style="padding:10px 16px;border-bottom:1px solid #f3f3f3;font-size:14px;font-weight:700;text-align:right;">${(num(i.price) * num(i.qty)).toFixed(3)} TND</td>
    </tr>`).join('');

  return wrap(`
    <h1 style="font-size:22px;font-weight:900;color:#111;margin:0 0 8px;">✅ Commande confirmée !</h1>
    <p style="font-size:15px;color:#555;margin:0 0 24px;">Bonjour <strong>${esc(p.prenom)}</strong>, merci pour votre commande.</p>

    <div style="background:#FFFCEF;border:2px solid #FFB800;border-radius:10px;padding:14px 20px;margin-bottom:24px;text-align:center;">
      <div style="font-size:11px;color:#888;font-weight:700;text-transform:uppercase;letter-spacing:.5px;margin-bottom:4px;">Numéro de commande</div>
      <div style="font-size:22px;font-weight:900;color:#111;">#${esc(p.orderId)}</div>
    </div>

    <div style="font-size:12px;font-weight:700;color:#888;text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px;">Articles</div>
    <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #ececec;border-radius:10px;overflow:hidden;margin-bottom:18px;">${rows}</table>

    <table width="100%" cellpadding="0" cellspacing="0" style="margin-bottom:20px;">
      <tr><td style="padding:4px 0;font-size:13px;color:#666;">Sous-total</td><td style="padding:4px 0;font-size:13px;color:#666;text-align:right;">${num(p.subtotal).toFixed(3)} TND</td></tr>
      <tr><td style="padding:4px 0;font-size:13px;color:#666;">Livraison</td><td style="padding:4px 0;font-size:13px;color:#666;text-align:right;">${num(p.delivery).toFixed(3)} TND</td></tr>
      ${num(p.discount) > 0 ? `<tr><td style="padding:4px 0;font-size:13px;color:#16a34a;font-weight:700;">Réduction</td><td style="padding:4px 0;font-size:13px;color:#16a34a;font-weight:700;text-align:right;">-${num(p.discount).toFixed(3)} TND</td></tr>` : ''}
      <tr><td colspan="2" style="border-top:2px solid #ececec;padding-top:8px;"></td></tr>
      <tr><td style="font-size:16px;font-weight:900;color:#111;">TOTAL</td><td style="font-size:16px;font-weight:900;color:#111;text-align:right;">${num(p.total).toFixed(3)} TND</td></tr>
    </table>

    <div style="background:#F8F9FA;border-radius:10px;padding:14px 16px;margin-bottom:20px;">
      <div style="font-size:11px;font-weight:700;color:#888;text-transform:uppercase;letter-spacing:.5px;margin-bottom:6px;">📍 Adresse de livraison</div>
      <div style="font-size:14px;color:#111;line-height:1.7;"><strong>${esc(p.prenom)} ${esc(p.nom)}</strong><br>${esc(p.rue)}<br>${[p.localite, p.delegation, p.governorat].filter(Boolean).map(esc).join(', ')}<br>📞 +216 ${esc(p.tel)}</div>
    </div>
    <p style="font-size:13px;color:#666;margin:0 0 4px;">💵 <strong>Paiement à la livraison</strong> — Délai estimé : <strong>48–72h</strong></p>
    <p style="font-size:13px;color:#666;margin:0 0 20px;">Notre équipe vous contactera dans les <strong>24h</strong> pour confirmer.</p>
    ${btn(`${SITE}/suivi-commande`, 'Suivre ma commande →')}
  `);
}

/* ── Template: order_status ─────────────────────────────────────── */
export const WC_STATUS: Record<string, { label: string; message: string; color: string; icon: string }> = {
  pending:    { label: 'En attente de paiement', message: 'Votre commande est en attente de paiement.', color: '#888', icon: '⏳' },
  processing: { label: 'En cours de traitement', message: 'Votre commande est confirmée ! Nous préparons votre colis.', color: '#2563eb', icon: '📦' },
  'on-hold':  { label: 'En attente',             message: 'Votre commande est temporairement en attente.', color: '#d97706', icon: '⏸' },
  completed:  { label: 'Livrée',                 message: 'Votre commande a été livrée avec succès. Merci pour votre confiance !', color: '#16a34a', icon: '🎉' },
  cancelled:  { label: 'Annulée',                message: 'Votre commande a été annulée. Contactez-nous pour plus d\'informations.', color: '#dc2626', icon: '❌' },
  refunded:   { label: 'Remboursée',             message: 'Votre commande a été remboursée. Le virement peut prendre 3-5 jours ouvrables.', color: '#7c3aed', icon: '↩️' },
  failed:     { label: 'Échouée',                message: 'Votre commande a rencontré un problème. Contactez notre support.', color: '#dc2626', icon: '⚠️' },
};

export interface OrderStatusPayload {
  type: 'order_status';
  to: string; orderId: string | number; prenom: string; wcStatus: string;
}

export function htmlOrderStatus(p: OrderStatusPayload): string {
  const s = (Object.hasOwn(WC_STATUS, p.wcStatus) ? WC_STATUS[p.wcStatus] : null)
    ?? { label: esc(p.wcStatus), message: `Statut : ${esc(p.wcStatus)}`, color: '#555', icon: '📬' };
  return wrap(`
    <h1 style="font-size:20px;font-weight:900;color:#111;margin:0 0 8px;">${s.icon} Mise à jour de commande</h1>
    <p style="font-size:15px;color:#555;margin:0 0 24px;">Bonjour <strong>${esc(p.prenom)}</strong>,</p>

    <div style="background:#FFFCEF;border:2px solid #FFB800;border-radius:10px;padding:14px 20px;margin-bottom:20px;text-align:center;">
      <div style="font-size:11px;color:#888;font-weight:700;text-transform:uppercase;letter-spacing:.5px;margin-bottom:4px;">Commande</div>
      <div style="font-size:20px;font-weight:900;color:#111;">#${esc(p.orderId)}</div>
    </div>

    <div style="background:${s.color}18;border:1.5px solid ${s.color}40;border-radius:10px;padding:16px 18px;margin-bottom:20px;">
      <div style="font-size:12px;font-weight:700;color:${s.color};text-transform:uppercase;letter-spacing:.5px;margin-bottom:4px;">Nouveau statut</div>
      <div style="font-size:16px;font-weight:900;color:${s.color};">${s.label}</div>
      <div style="font-size:13px;color:#555;margin-top:8px;">${s.message}</div>
    </div>
    ${btn(`${SITE}/suivi-commande`, 'Suivre ma commande →')}
  `);
}

/* ── Template: welcome ──────────────────────────────────────────── */
export interface WelcomePayload {
  type: 'welcome';
  to: string; firstName: string; lastName: string;
}

export function htmlWelcome(p: WelcomePayload): string {
  return wrap(`
    <h1 style="font-size:22px;font-weight:900;color:#111;margin:0 0 8px;">🎉 Bienvenue sur shop.toprix.tn !</h1>
    <p style="font-size:15px;color:#555;margin:0 0 20px;">Bonjour <strong>${esc(p.firstName)} ${esc(p.lastName)}</strong>,<br>Votre compte a été créé avec succès.</p>

    <div style="background:#F8F9FA;border-radius:12px;padding:20px;margin-bottom:20px;">
      <div style="font-size:14px;font-weight:700;color:#111;margin-bottom:12px;">Avec votre compte vous pouvez :</div>
      <ul style="margin:0;padding:0 0 0 18px;font-size:14px;color:#555;line-height:2;">
        <li>Suivre vos commandes en temps réel</li>
        <li>Sauvegarder votre adresse de livraison</li>
        <li>Accéder à l'historique de vos achats</li>
        <li>Profiter d'offres exclusives membres</li>
      </ul>
    </div>
    ${btn(`${SITE}/shop`, 'Découvrir nos produits →')}
  `);
}

/* ── Template: contact ──────────────────────────────────────────── */
export interface ContactPayload {
  type: 'contact';
  name: string; email: string; subject: string; message: string;
}

export function htmlContact(p: ContactPayload): string {
  return wrap(`
    <h1 style="font-size:20px;font-weight:900;color:#111;margin:0 0 8px;">📩 Nouveau message de contact</h1>

    <table width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #ececec;border-radius:10px;overflow:hidden;margin-bottom:20px;">
      <tr style="background:#F8F9FA;">
        <td style="padding:10px 16px;font-size:12px;font-weight:700;color:#888;width:100px;">Nom</td>
        <td style="padding:10px 16px;font-size:14px;color:#111;font-weight:600;">${esc(p.name)}</td>
      </tr>
      <tr>
        <td style="padding:10px 16px;font-size:12px;font-weight:700;color:#888;border-top:1px solid #f3f3f3;">Email</td>
        <td style="padding:10px 16px;font-size:14px;color:#111;border-top:1px solid #f3f3f3;"><a href="mailto:${esc(p.email)}" style="color:#FFB800;">${esc(p.email)}</a></td>
      </tr>
      <tr style="background:#F8F9FA;">
        <td style="padding:10px 16px;font-size:12px;font-weight:700;color:#888;border-top:1px solid #f3f3f3;">Sujet</td>
        <td style="padding:10px 16px;font-size:14px;color:#111;font-weight:600;border-top:1px solid #f3f3f3;">${esc(p.subject)}</td>
      </tr>
    </table>

    <div style="font-size:12px;font-weight:700;color:#888;text-transform:uppercase;letter-spacing:.5px;margin-bottom:8px;">Message</div>
    <div style="background:#FFFCEF;border:1.5px solid #FFB800;border-radius:10px;padding:16px 18px;font-size:14px;color:#111;line-height:1.7;white-space:pre-wrap;">${esc(String(p.message ?? '').slice(0, 5000))}</div>
    ${btn(`mailto:${esc(p.email)}`, `Répondre à ${esc(p.name)} →`)}
  `);
}

/* ── Template: password_reset (texte fixe : seul le lien du site change) ── */
export interface PasswordResetPayload {
  type: 'password_reset';
  to: string; resetLink: string;
}

export function htmlPasswordReset(p: PasswordResetPayload): string {
  return wrap(`
    <h1 style="font-size:22px;font-weight:900;color:#111;margin:0 0 8px;">🔒 Réinitialisation du mot de passe</h1>
    <p style="font-size:15px;color:#555;margin:0 0 20px;">Bonjour,<br>Vous avez demandé à réinitialiser votre mot de passe.</p>

    <div style="background:#FFFCEF;border:2px solid #FFB800;border-radius:10px;padding:16px 18px;margin-bottom:20px;">
      <p style="font-size:13px;color:#555;margin:0 0 8px;">Cliquez sur le bouton ci-dessous pour définir un nouveau mot de passe. Ce lien est valable <strong>30 minutes</strong>.</p>
      <p style="font-size:12px;color:#aaa;margin:0;">Si vous n'avez pas fait cette demande, ignorez cet email.</p>
    </div>
    ${btn(esc(p.resetLink), 'Réinitialiser mon mot de passe →')}
    <p style="font-size:11px;color:#aaa;text-align:center;margin-top:16px;">Ou copiez ce lien : <span style="word-break:break-all;">${esc(p.resetLink)}</span></p>
  `);
}

/* ── Envoi ──────────────────────────────────────────────────────── */
export const SMTP_OK =
  !!process.env.SMTP_USER &&
  !!process.env.SMTP_PASSWORD &&
  !process.env.SMTP_PASSWORD.startsWith('REMPLACER') &&
  !process.env.SMTP_PASSWORD.startsWith('CHANGER');

export async function envoyer(to: string, subject: string, html: string, replyTo?: string): Promise<void> {
  if (!SMTP_OK) throw new Error('SMTP not configured');
  await transporter.sendMail({ from: FROM, to, subject, html, ...(replyTo ? { replyTo } : {}) });
}

/** Adresse de la boutique, qui recoit les messages du formulaire de contact. */
export const ADMIN_EMAIL = process.env.SMTP_USER || '';

/* ── Commande : construite a partir de la reponse WooCommerce ───── */
interface WcLigne { name?: string; quantity?: number; price?: number | string; total?: string; image?: { src?: string } }
interface WcCommande {
  id?: number; number?: string; total?: string; discount_total?: string; shipping_total?: string;
  billing?: Record<string, string>; shipping?: Record<string, string>;
  line_items?: WcLigne[]; meta_data?: { key?: string; value?: unknown }[];
}

/** Email « commande confirmee », rempli avec la commande telle que WooCommerce l'a enregistree. */
export async function emailCommande(o: WcCommande): Promise<void> {
  const b = o.billing ?? {};
  if (!emailOk(b.email)) return;
  const ref = o.meta_data?.find(m => m.key === '_toprix_order_id')?.value;
  const orderId = typeof ref === 'string' && ref ? ref : String(o.number ?? o.id ?? '');
  const items = (o.line_items ?? []).map(li => ({
    name: String(li.name ?? ''), qty: num(li.quantity), price: num(li.price), img: li.image?.src ?? '',
  }));
  const delivery = num(o.shipping_total);
  const total = num(o.total);
  const p: OrderConfirmPayload = {
    to: b.email, orderId,
    prenom: b.first_name ?? '', nom: b.last_name ?? '',
    tel: String(b.phone ?? '').replace(/^\+216\s*/, ''),
    governorat: b.state ?? '', delegation: b.city ?? '', localite: b.address_2 ?? '', rue: b.address_1 ?? '',
    items, subtotal: items.reduce((s, i) => s + i.price * i.qty, 0), delivery,
    discount: num(o.discount_total), total,
  };
  await envoyer(b.email, `✅ Commande #${ligne(orderId, 30)} confirmée — shop.toprix.tn`, htmlOrderConfirmation(p));
}

/** Email « mise a jour de commande », envoye par le webhook WooCommerce. */
export async function emailStatut(to: string, orderId: string | number, prenom: string, wcStatus: string): Promise<void> {
  if (!emailOk(to)) return;
  const s = Object.hasOwn(WC_STATUS, wcStatus) ? WC_STATUS[wcStatus] : null;
  await envoyer(to, `📦 Commande #${ligne(orderId, 30)} — ${s?.label ?? ligne(wcStatus, 30)}`,
    htmlOrderStatus({ type: 'order_status', to, orderId, prenom, wcStatus }));
}

/** Email de bienvenue, envoye une fois le compte cree dans WooCommerce. */
export async function emailBienvenue(to: string, firstName: string, lastName: string): Promise<void> {
  if (!emailOk(to)) return;
  await envoyer(to, `🎉 Bienvenue sur shop.toprix.tn, ${ligne(firstName, 40)} !`,
    htmlWelcome({ type: 'welcome', to, firstName: ligne(firstName, 60), lastName: ligne(lastName, 60) }));
}

/* ── Limite d'envois par personne (memoire du serveur) ──────────── */
const compteurs = new Map<string, number[]>();
/** true si la cle a encore droit a un envoi : au plus `max` envois par `fenetreMs`. */
export function limite(cle: string, max: number, fenetreMs = 60 * 60 * 1000): boolean {
  const now = Date.now();
  const t = (compteurs.get(cle) ?? []).filter(x => now - x < fenetreMs);
  if (t.length >= max) { compteurs.set(cle, t); return false; }
  t.push(now); compteurs.set(cle, t);
  if (compteurs.size > 5000) for (const [k, v] of compteurs) if (!v.some(x => now - x < fenetreMs)) compteurs.delete(k);
  return true;
}
