import { createNavigationContainerRef } from '@react-navigation/native';
import type { AppStackParamList } from './types';

/** Référence globale : navigation depuis une notification ou le bandeau « nouvelle commande ». */
export const navigationRef = createNavigationContainerRef<AppStackParamList>();

let pending: (() => void) | null = null;

export function openOrder(orderId: number) {
  const go = () => navigationRef.navigate('ShopOrderDetail', { orderId });
  if (navigationRef.isReady()) go();
  else pending = go;
}

/** Appelé quand le conteneur de navigation est prêt (démarrage depuis une notification). */
export function flushPendingNavigation() {
  if (pending && navigationRef.isReady()) {
    const go = pending;
    pending = null;
    go();
  }
}
