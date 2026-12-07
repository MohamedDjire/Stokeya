/**
 * Capture de l'événement `beforeinstallprompt` (Chrome / Edge / Android).
 * Chrome ne l'émet qu'une fois, souvent avant que la page /installer soit chargée :
 * on l'écoute donc dès le démarrage (import dans main.tsx) et on le garde ici.
 */

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

let deferred: BeforeInstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferred = event as BeforeInstallPromptEvent;
    emit();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
    installed = true;
    emit();
  });
}

export function canPromptInstall() {
  return deferred !== null;
}

export function wasJustInstalled() {
  return installed;
}

export function onInstallStateChange(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Ouvre la fenêtre d'installation native. Renvoie true si l'utilisateur accepte. */
export async function promptInstall(): Promise<boolean> {
  const event = deferred;
  if (!event) return false;
  deferred = null;
  await event.prompt();
  const choice = await event.userChoice;
  emit();
  return choice.outcome === 'accepted';
}

/** L'app tourne déjà en mode installé (icône sur l'écran d'accueil). */
export function isRunningStandalone() {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export type DevicePlatform = 'android' | 'ios' | 'desktop';

export function detectPlatform(ua = navigator.userAgent): DevicePlatform {
  // iPadOS 13+ se présente comme un Mac : on le repère au tactile.
  const isIPadOS = /Macintosh/.test(ua) && (navigator.maxTouchPoints || 0) > 1;
  if (/iphone|ipad|ipod/i.test(ua) || isIPadOS) return 'ios';
  if (/android/i.test(ua)) return 'android';
  return 'desktop';
}

/** Navigateurs intégrés (WhatsApp, Facebook, Instagram…) où l'installation est impossible. */
export function detectInAppBrowser(ua = navigator.userAgent): string | null {
  if (/WhatsApp/i.test(ua)) return 'WhatsApp';
  if (/FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)) return 'Facebook';
  if (/Instagram/i.test(ua)) return 'Instagram';
  if (/Messenger/i.test(ua)) return 'Messenger';
  if (/TikTok|musical_ly|Bytedance/i.test(ua)) return 'TikTok';
  if (/Snapchat/i.test(ua)) return 'Snapchat';
  if (/Telegram/i.test(ua)) return 'Telegram';
  if (/\bLine\//i.test(ua)) return 'Line';
  if (/; wv\)/.test(ua)) return 'une application';
  return null;
}
