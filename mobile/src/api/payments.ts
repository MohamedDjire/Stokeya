import { api } from './client';

export interface PaymentMethodOption {
  code: string;
  label: string;
  kind: 'mobile_money' | 'card' | 'other' | string;
}

export interface PaymentMethodGroup {
  code: string;
  label: string;
  methods: PaymentMethodOption[];
}

export interface SubscriptionCheckout {
  id: number;
  client_reference: string;
  amount: string;
  currency: string;
  launch_url: string;
  wave_launch_url: string;
  plan_code: string;
  plan_name: string;
  billing_cycle: string;
  months?: number;
  status: string;
}

export interface CheckoutStatus {
  status: string;
  payment_status?: string;
  plan_name?: string;
  detail?: string;
}

/** Moyens de paiement disponibles dans le pays (Wave, Orange Money, MTN, carte…). */
export async function fetchPaymentMethods(country?: string | null) {
  const { data } = await api.get('/payments/saspay/methods/', { params: country ? { country } : undefined });
  return data as { country: string; country_name: string; groups: PaymentMethodGroup[] };
}

/** Crée la session de paiement sécurisée de l'abonnement (page SasPay : mobile money ou carte). */
export async function createSubscriptionPayment(planCode: string, billingCycle: 'monthly' | 'annual', country?: string) {
  const { data } = await api.post('/payments/saspay/checkout/', {
    plan_code: planCode,
    billing_cycle: billingCycle,
    months: billingCycle === 'annual' ? 12 : 1,
    network: 'hosted',
    phone: '',
    otp: '',
    country: country || '',
  });
  return (data as { checkout: SubscriptionCheckout }).checkout;
}

export async function fetchSubscriptionPaymentStatus(checkoutId: number): Promise<CheckoutStatus> {
  const { data } = await api.get('/payments/saspay/status/', { params: { subscription_checkout_id: checkoutId } });
  return data;
}

export function isPaid(s: CheckoutStatus) {
  return s.status === 'completed' || s.payment_status === 'paid';
}

export function isFailed(s: CheckoutStatus) {
  return s.status === 'failed' || s.status === 'expired' || s.status === 'cancelled';
}
