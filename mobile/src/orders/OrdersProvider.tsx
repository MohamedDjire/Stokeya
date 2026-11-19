/**
 * Commandes en ligne au premier plan :
 * - interroge le serveur toutes les 20 s quand l'app est ouverte (et au retour au premier plan) ;
 * - détecte les nouvelles commandes et affiche un bandeau animé (+ vibration) ;
 * - partage la liste des commandes à traiter (accueil, onglet Plus, pastille de l'icône).
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fetchShopOrders, type ShopOrder } from '../api/shop';
import { useAppSelector } from '../store/hooks';
import { hasModuleAccess } from '../utils/permissions';
import { warning as hapticAlert } from '../utils/haptics';
import NewOrderBanner from './NewOrderBanner';
import { onForegroundOrder, registerForOrderPush, setAppBadge, setupNotifications } from './push';

const POLL_MS = 20_000;
const SEEN_KEY = 'stokeya.orders.lastSeenId';

type OrdersState = {
  /** Commandes en attente de validation (les plus récentes d'abord). */
  pending: ShopOrder[];
  pendingCount: number;
  /** false si l'utilisateur n'a pas accès aux ventes / commandes. */
  enabled: boolean;
  refresh: () => Promise<void>;
};

const OrdersContext = createContext<OrdersState>({
  pending: [],
  pendingCount: 0,
  enabled: false,
  refresh: async () => undefined,
});

export const useOrders = () => useContext(OrdersContext);

export function OrdersProvider({ children }: { children: ReactNode }) {
  const user = useAppSelector((s) => s.auth.user);
  const allowed = hasModuleAccess(user?.permissions, 'sales');
  const [pending, setPending] = useState<ShopOrder[]>([]);
  const [enabled, setEnabled] = useState(allowed);
  const [fresh, setFresh] = useState<ShopOrder[]>([]);
  const lastSeen = useRef<number | null>(null);
  const busy = useRef(false);
  const stopped = useRef(false);

  const refresh = useCallback(async () => {
    if (!allowed || stopped.current || busy.current) return;
    busy.current = true;
    try {
      const rows = (await fetchShopOrders({ status: 'pending' }))
        .sort((a, b) => b.id - a.id);
      setPending(rows);
      setEnabled(true);
      setAppBadge(rows.length);

      if (lastSeen.current == null) {
        const stored = Number(await AsyncStorage.getItem(SEEN_KEY).catch(() => null));
        lastSeen.current = Number.isFinite(stored) && stored > 0 ? stored : null;
      }
      const maxId = rows.length ? rows[0].id : 0;
      if (lastSeen.current == null) {
        // Premier lancement : on ne crie pas pour les commandes déjà là.
        lastSeen.current = maxId;
      } else {
        const news = rows.filter((o) => o.id > (lastSeen.current as number));
        if (news.length) {
          setFresh(news);
          hapticAlert();
        }
        lastSeen.current = Math.max(lastSeen.current, maxId);
      }
      void AsyncStorage.setItem(SEEN_KEY, String(lastSeen.current)).catch(() => undefined);
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 401 || status === 403) {
        stopped.current = true;
        setEnabled(false);
      }
    } finally {
      busy.current = false;
    }
  }, [allowed]);

  // Notifications système + inscription du téléphone.
  useEffect(() => {
    if (!allowed) return undefined;
    const cleanup = setupNotifications();
    void registerForOrderPush();
    onForegroundOrder(() => { void refresh(); });
    return () => { onForegroundOrder(null); cleanup(); };
  }, [allowed, refresh]);

  // Interrogation régulière quand l'app est au premier plan.
  useEffect(() => {
    if (!allowed) return undefined;
    stopped.current = false;
    void refresh();
    let timer: ReturnType<typeof setInterval> | null = setInterval(() => { void refresh(); }, POLL_MS);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refresh();
        if (!timer) timer = setInterval(() => { void refresh(); }, POLL_MS);
      } else if (timer) {
        clearInterval(timer);
        timer = null;
      }
    });
    return () => {
      if (timer) clearInterval(timer);
      sub.remove();
    };
  }, [allowed, refresh]);

  const value = useMemo<OrdersState>(() => ({
    pending,
    pendingCount: pending.length,
    enabled: allowed && enabled,
    refresh,
  }), [pending, allowed, enabled, refresh]);

  return (
    <OrdersContext.Provider value={value}>
      {children}
      <NewOrderBanner orders={fresh} onDismiss={() => setFresh([])} />
    </OrdersContext.Provider>
  );
}
