import { Alert as RNAlert, Platform, type AlertButton } from 'react-native';

/**
 * Remplace `Alert` de React Native : sur web / Windows, `Alert.alert` ne fait rien.
 * On y utilise les boîtes natives du navigateur (alert / confirm) pour garder
 * le même comportement que sur Android et iOS.
 */
function webAlert(title: string, message?: string, buttons?: AlertButton[]) {
  const text = [title, message].filter(Boolean).join('\n\n');
  if (typeof window === 'undefined') return;
  if (!buttons || buttons.length === 0) {
    window.alert(text);
    return;
  }
  const cancel = buttons.find((b) => b.style === 'cancel');
  const actions = buttons.filter((b) => b !== cancel);
  if (actions.length === 0) {
    window.alert(text);
    cancel?.onPress?.();
    return;
  }
  if (actions.length === 1 && !cancel) {
    window.alert(text);
    actions[0].onPress?.();
    return;
  }
  if (actions.length === 1) {
    if (window.confirm(`${text}\n\n→ ${actions[0].text || 'OK'} ?`)) actions[0].onPress?.();
    else cancel?.onPress?.();
    return;
  }
  // Plusieurs choix : on propose chaque action tour à tour.
  for (const action of actions) {
    if (window.confirm(`${text}\n\n→ ${action.text || 'OK'} ?`)) {
      action.onPress?.();
      return;
    }
  }
  cancel?.onPress?.();
}

export const Alert = {
  alert(title: string, message?: string, buttons?: AlertButton[]) {
    if (Platform.OS === 'web') webAlert(title, message, buttons);
    else RNAlert.alert(title, message, buttons);
  },
};

/** Confirmation simple, renvoie une promesse (pratique avec async/await). */
export function confirmAsync(
  title: string,
  message: string,
  confirmText = 'Confirmer',
  destructive = false,
): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(title, message, [
      { text: 'Annuler', style: 'cancel', onPress: () => resolve(false) },
      { text: confirmText, style: destructive ? 'destructive' : 'default', onPress: () => resolve(true) },
    ]);
  });
}
