import { registerSW } from 'virtual:pwa-register';

const UPDATE_CHECK_MS = 30 * 60 * 1000;

/**
 * Enregistre le service worker en mode « autoUpdate » : dès qu'une nouvelle version
 * du site est en ligne, elle s'installe et la page se recharge toute seule.
 * Sans ça, un téléphone pouvait afficher l'ancienne version gardée en cache
 * (ex. route /installer inconnue → renvoi vers la connexion).
 */
export function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  registerSW({
    immediate: true,
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      const check = () => {
        if (navigator.onLine) void registration.update().catch(() => undefined);
      };
      window.setInterval(check, UPDATE_CHECK_MS);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') check();
      });
    },
  });
}
