import AsyncStorage from '@react-native-async-storage/async-storage';
import { knownCountry } from '../payments/operators';

const KEY = 'stokeya.country';

async function fetchJson(url: string, ms = 5000): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    return res.ok ? await res.json() : null;
  } finally {
    clearTimeout(timer);
  }
}

/** Région du téléphone (ex. « fr-CI » → CI), utilisée si la localisation réseau échoue. */
function deviceRegion(): string {
  try {
    const locale = Intl.DateTimeFormat().resolvedOptions().locale || '';
    const region = locale.split(/[-_]/)[1] || '';
    return knownCountry(region);
  } catch {
    return '';
  }
}

/**
 * Pays où se trouve l'utilisateur, d'après sa connexion internet (comme le site web),
 * puis d'après la région du téléphone. Renvoie '' si le pays n'est pas couvert.
 */
export async function detectCountry(): Promise<string> {
  const lookups: Array<[string, (d: Record<string, unknown>) => unknown]> = [
    ['https://ipwho.is/', (d) => d.country_code],
    ['https://api.country.is/', (d) => d.country],
  ];
  for (const [url, pick] of lookups) {
    try {
      const data = (await fetchJson(url)) as Record<string, unknown> | null;
      const code = knownCountry(typeof data === 'object' && data ? String(pick(data) || '') : '');
      if (code) {
        void AsyncStorage.setItem(KEY, code);
        return code;
      }
    } catch {
      // service suivant
    }
  }
  const cached = knownCountry(await AsyncStorage.getItem(KEY).catch(() => ''));
  return cached || deviceRegion();
}
