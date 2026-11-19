/** Abonnement Stokeya — version web / Windows (le site lui-même : achat du pack possible). */
export const SUBSCRIPTION_SALES_IN_APP = true;

export const BILLING_TEXT = {
  expired:
    'Votre abonnement a expiré. Vous pouvez consulter vos données, mais vous ne pouvez plus encaisser, vendre, ajouter, retirer ni transférer. Renouvelez votre abonnement pour continuer — vos données sont conservées.',
  expiredButton: 'Renouveler',
  shopLocked: 'La boutique en ligne n’est pas active sur votre pack. Renouvelez ou passez au pack Business pour voir et traiter vos commandes.',
  plansLink: 'Voir les packs' as string | undefined,
};

export function stripUpsell(message: string): string {
  return message;
}
