import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

/** Retours tactiles discrets ; silencieux sur web / Windows et en cas d'erreur. */
const enabled = Platform.OS === 'ios' || Platform.OS === 'android';

export function tap() {
  if (enabled) Haptics.selectionAsync().catch(() => undefined);
}

export function impact() {
  if (enabled) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => undefined);
}

export function success() {
  if (enabled) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
}

export function warning() {
  if (enabled) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
}

export function error() {
  if (enabled) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
}
