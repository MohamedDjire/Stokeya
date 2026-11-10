const WRITE_METHODS = new Set(['post', 'put', 'patch', 'delete']);

const ALLOWED_WRITE_FRAGMENTS = [
  '/company/subscription/change/',
  '/company/subscription/settings/',
  '/payments/wave/subscription/',
  '/auth/',
];

let writeLocked = false;
const listeners = new Set<() => void>();

export const SUBSCRIPTION_EXPIRED_MESSAGE =
  'Votre abonnement a expiré. Vous pouvez consulter vos données, mais vous ne pouvez plus encaisser, vendre, ajouter, retirer ni transférer. Renouvelez votre abonnement pour continuer — vos données sont conservées.';

export function setWriteLocked(locked: boolean) {
  writeLocked = locked;
}

export function isWriteLocked() {
  return writeLocked;
}

export function onSubscriptionExpired(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifySubscriptionExpired() {
  listeners.forEach((listener) => listener());
}

export function assertWritable(): boolean {
  if (!writeLocked) return true;
  notifySubscriptionExpired();
  return false;
}

export function isSubscriptionExpiredError(error: unknown): boolean {
  const detail = (error as { response?: { data?: { detail?: unknown }; status?: number } })?.response;
  if (detail?.status !== 403) return false;
  const message = detail.data?.detail;
  return typeof message === 'string' && message.toLowerCase().includes('abonnement a expiré');
}

export function isAllowedWriteUrl(url = '', method = 'get'): boolean {
  if (!WRITE_METHODS.has(method.toLowerCase())) return true;
  const path = url.toLowerCase();
  if (ALLOWED_WRITE_FRAGMENTS.some((fragment) => path.includes(fragment))) return true;
  if (path.includes('/payments/saspay/checkout/') && !path.includes('sale')) return true;
  if (path.includes('/notifications/')) return true;
  return false;
}
