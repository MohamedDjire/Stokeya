/**
 * Abonnement Stokeya — version Android / iOS (apps des stores).
 *
 * L'abonnement se souscrit et se paie uniquement sur le site : ces apps ne contiennent
 * aucun prix, aucun bouton ni lien de paiement d'abonnement (donc aucune commission
 * Apple / Google). Elles affichent seulement le pack en cours et ses limites.
 *
 * La version web / Windows (le site) est dans billing.web.ts : Metro choisit le bon fichier
 * selon la plateforme, si bien que les textes d'achat ne sont même pas présents dans les apps.
 *
 * Les encaissements des commerçants (caisse, Wave / Orange Money de leurs clients, boutique
 * en ligne) vendent des biens physiques : ils ne sont pas concernés et restent dans l'app.
 */
export const SUBSCRIPTION_SALES_IN_APP = false;

export const BILLING_TEXT = {
  expired:
    'Votre abonnement a expiré. Vos données sont conservées et restent consultables, mais l’encaissement, la vente et les modifications de stock sont suspendus.',
  expiredButton: 'Voir mon pack',
  shopLocked: 'La boutique en ligne n’est pas incluse dans votre pack actuel : le détail des commandes n’est pas disponible.',
  /** Pas de lien vers les offres dans les apps des stores. */
  plansLink: undefined as string | undefined,
};

/** Phrases d'incitation à l'achat renvoyées par le serveur (pensées pour le site). */
const UPSELL = [
  /\s*Passez (?:à un|au) pack[^.]*\.?/gi,
  /\s*(?:ou )?[Rr]enouvelez[^.]*\.?/g,
  /\s*Mettez à niveau[^.]*\.?/gi,
  /\s*Cette fonctionnalité nécessite un pack supérieur[^.]*\.?/gi,
];

/** Retire les appels à acheter / renouveler d'un message du serveur. */
export function stripUpsell(message: string): string {
  if (!message) return message;
  let out = message;
  for (const re of UPSELL) out = out.replace(re, '');
  out = out.replace(/\s{2,}/g, ' ').replace(/\s+([.,;:])/g, '$1').trim();
  return out || 'Cette action n’est pas incluse dans votre pack actuel.';
}
