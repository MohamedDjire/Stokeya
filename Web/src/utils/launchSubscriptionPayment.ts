import { createSubscriptionPayment } from '../api/payments';
import { getCachedCountry, warmCountryCache } from './detectCountry';

/** Ouvre directement la page de paiement SasPay, sans écran intermédiaire STOKEYA. */
export async function launchSubscriptionPayment(options: {
  planCode: string;
  months?: number;
  billingCycle?: 'monthly' | 'annual';
  phone?: string;
  country?: string;
}): Promise<void> {
  warmCountryCache();
  const months = options.months && [1, 12].includes(options.months)
    ? options.months
    : 1;
  const billingCycle = options.billingCycle
    || (months >= 12 ? 'annual' : 'monthly');
  // Ne pas attendre la géolocalisation : le cache ou le pays entreprise suffisent.
  const country = options.country || getCachedCountry();
  const session = await createSubscriptionPayment(
    options.planCode,
    billingCycle,
    months,
    'hosted',
    options.phone || '',
    '',
    country,
  );
  const url = session.checkout.launch_url || session.checkout.wave_launch_url;
  if (!url) {
    throw new Error('La page de paiement n’a pas pu s’ouvrir.');
  }
  window.location.assign(url);
}
