/**
 * Notifications sur le téléphone : canal « Commandes » (Android), permission, jeton Expo Push
 * enregistré côté serveur, et ouverture de la commande quand on touche la notification.
 *
 * - Expo Go Android ne gère plus les notifications push (SDK 53+) : le module n'y est pas chargé,
 *   l'app garde le bandeau in-app (interrogation du serveur toutes les 20 s).
 * - Web / Windows : bandeau in-app + titre de l'onglet.
 */
import { Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { api } from '../api/client';
import { openOrder } from '../navigation/ref';

type NotificationsModule = typeof import('expo-notifications');

const isExpoGo = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
const supported = Platform.OS !== 'web' && !(isExpoGo && Platform.OS === 'android');
const TOKEN_KEY = 'stokeya.pushToken';
/** Canal Android des commandes : sonnerie de notification du téléphone, priorité maximale
 *  (doit correspondre au serveur). */
export const ORDERS_CHANNEL = 'commandes_tel';
const ORDERS_SOUND = 'default';
/** Anciens canaux : un canal Android ne peut pas changer de son, on les remplace. */
const LEGACY_CHANNELS = ['orders', 'commandes'];

let mod: NotificationsModule | null = null;
function N(): NotificationsModule | null {
  if (!supported) return null;
  if (!mod) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      mod = require('expo-notifications') as NotificationsModule;
    } catch {
      return null;
    }
  }
  return mod;
}

function projectId(): string | null {
  const id = Constants.easConfig?.projectId
    || (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId;
  return id && /^[0-9a-f-]{36}$/i.test(id) ? id : null;
}

let foregroundHandler: ((orderId: number | null) => void) | null = null;

/** Quand l'app est ouverte, la commande arrive par le bandeau in-app (pas de doublon système). */
export function onForegroundOrder(handler: ((orderId: number | null) => void) | null) {
  foregroundHandler = handler;
}

function orderIdFrom(data: unknown): number | null {
  const d = (data || {}) as { order_id?: unknown; type?: unknown };
  const id = Number(d.order_id);
  return Number.isFinite(id) && id > 0 ? id : null;
}

let configured = false;

/** Configuration (une fois) : affichage au premier plan, canal Android, ouverture au toucher. */
export function setupNotifications(): () => void {
  const Notifications = N();
  if (!Notifications || configured) return () => undefined;
  configured = true;

  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      const id = orderIdFrom(notification.request.content.data);
      if (id && foregroundHandler) {
        foregroundHandler(id);
        return { shouldShowBanner: false, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true };
      }
      return { shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: true };
    },
  });

  if (Platform.OS === 'android') {
    void Notifications.setNotificationChannelAsync(ORDERS_CHANNEL, {
      name: 'Commandes en ligne',
      description: 'Alerte à chaque nouvelle commande, avec la sonnerie de notification du téléphone.',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 300, 200, 300],
      enableVibrate: true,
      lightColor: '#0D9488',
      sound: ORDERS_SOUND,
      showBadge: true,
      lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    }).catch(() => undefined);
    LEGACY_CHANNELS.forEach((id) => { void Notifications.deleteNotificationChannelAsync(id).catch(() => undefined); });
  }

  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const id = orderIdFrom(response.notification.request.content.data);
    if (id) openOrder(id);
  });

  // App lancée en touchant une notification.
  try {
    const last = Notifications.getLastNotificationResponse();
    const id = last ? orderIdFrom(last.notification.request.content.data) : null;
    if (id) {
      openOrder(id);
      Notifications.clearLastNotificationResponse?.();
    }
  } catch {
    // ignore
  }

  return () => sub.remove();
}

export type PushStatus = { ok: boolean; message: string };

let lastStatus: PushStatus = { ok: false, message: 'Pas encore vérifié.' };

/** État de l'inscription aux notifications (affiché dans « Mon compte »). */
export function pushStatus(): PushStatus {
  return lastStatus;
}

/** Demande la permission et inscrit ce téléphone aux alertes de commandes. */
export async function registerForOrderPush(): Promise<PushStatus> {
  const Notifications = N();
  if (!Notifications) {
    lastStatus = { ok: false, message: 'Notifications non disponibles sur cet appareil.' };
    return lastStatus;
  }
  try {
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') {
      lastStatus = { ok: false, message: 'Notifications refusées : autorisez-les dans les réglages du téléphone (Applications → Stokeya → Notifications).' };
      return lastStatus;
    }
    const pid = projectId();
    if (!pid) {
      lastStatus = { ok: false, message: 'Projet Expo non configuré.' };
      return lastStatus;
    }
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: pid });
    if (!token) {
      lastStatus = { ok: false, message: 'Jeton de notification indisponible.' };
      return lastStatus;
    }
    await api.post('/notifications/push-devices/', { token, platform: Platform.OS });
    await AsyncStorage.setItem(TOKEN_KEY, token);
    lastStatus = { ok: true, message: 'Ce téléphone reçoit les nouvelles commandes, même app fermée.' };
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    lastStatus = {
      ok: false,
      message: /firebase|fcm|google/i.test(raw)
        ? 'Notifications app fermée pas encore activées (configuration Firebase manquante dans cette version).'
        : 'Inscription aux notifications impossible pour le moment (réseau ?). Nouvel essai au prochain démarrage.',
    };
  }
  return lastStatus;
}

/** Notification locale d'essai : vérifie le son, la bannière et le canal « Commandes ». */
export async function sendTestNotification(): Promise<boolean> {
  const Notifications = N();
  if (!Notifications) return false;
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
  if (status !== 'granted') return false;
  await Notifications.scheduleNotificationAsync({
    content: {
      title: '🛍️ Test Stokeya',
      body: 'Voici le son et l’alerte d’une nouvelle commande.',
      sound: ORDERS_SOUND,
      data: { type: 'test' },
    },
    trigger: Platform.OS === 'android'
      ? { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 2, channelId: ORDERS_CHANNEL }
      : { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 2 },
  });
  return true;
}

/** À la déconnexion : ce téléphone ne reçoit plus les commandes de ce compte. */
export async function unregisterOrderPush(): Promise<void> {
  try {
    const token = await AsyncStorage.getItem(TOKEN_KEY);
    if (!token) return;
    await AsyncStorage.removeItem(TOKEN_KEY);
    await api.delete('/notifications/push-devices/', { data: { token } });
  } catch {
    // ignore
  }
}

/** Pastille sur l'icône de l'app (iOS / certains Android). */
export function setAppBadge(count: number) {
  const Notifications = N();
  Notifications?.setBadgeCountAsync(count).catch(() => undefined);
}
