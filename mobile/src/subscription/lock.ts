import { Alert } from '../utils/alert';
import { fetchSubscription } from '../api/subscription';
import { BILLING_TEXT } from '../config/billing';

const WRITE_METHODS = new Set(['post', 'put', 'patch', 'delete']);
const ALLOWED_WRITE_FRAGMENTS = [
  '/company/subscription/',
  '/auth/',
  '/notifications/',
];

export const SUBSCRIPTION_EXPIRED_MESSAGE = BILLING_TEXT.expired;

let writeLocked = false;
let renewHandler: (() => void) | null = null;

export function setWriteLocked(locked: boolean) {
  writeLocked = locked;
}

export function isWriteLocked() {
  return writeLocked;
}

export function setRenewHandler(handler: (() => void) | null) {
  renewHandler = handler;
}

export function notifySubscriptionExpired() {
  Alert.alert('Abonnement expiré', SUBSCRIPTION_EXPIRED_MESSAGE, [
    { text: 'Fermer', style: 'cancel' },
    ...(renewHandler ? [{ text: BILLING_TEXT.expiredButton, onPress: renewHandler }] : []),
  ]);
}

export function assertWritable(): boolean {
  if (!writeLocked) return true;
  notifySubscriptionExpired();
  return false;
}

export function isAllowedWriteUrl(url = '', method = 'get') {
  if (!WRITE_METHODS.has(method.toLowerCase())) return true;
  const path = url.toLowerCase();
  return ALLOWED_WRITE_FRAGMENTS.some((fragment) => path.includes(fragment));
}

export function isSubscriptionExpiredError(error: unknown): boolean {
  const response = (error as { response?: { status?: number; data?: { detail?: unknown } } }).response;
  if (response?.status !== 403) return false;
  const detail = response.data?.detail;
  return typeof detail === 'string' && detail.toLowerCase().includes('abonnement a expiré');
}

export async function refreshSubscriptionLock() {
  try {
    const sub = await fetchSubscription();
    setWriteLocked(!sub.is_valid);
    return sub;
  } catch {
    return null;
  }
}
