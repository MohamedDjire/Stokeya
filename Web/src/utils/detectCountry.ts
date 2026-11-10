/** Pays du navigateur : cache local d’abord, puis IP / géolocalisation. */

const COUNTRY_KEY = 'stokeya_pay_country';

function readCode(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const code = value.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(code) ? code : null;
}

export function getCachedCountry(): string {
  try {
    return sessionStorage.getItem(COUNTRY_KEY) || localStorage.getItem(COUNTRY_KEY) || '';
  } catch {
    return '';
  }
}

export function rememberCountry(code: string | null | undefined): void {
  const normalized = readCode(code || '');
  if (!normalized) return;
  try {
    sessionStorage.setItem(COUNTRY_KEY, normalized);
    localStorage.setItem(COUNTRY_KEY, normalized);
  } catch {
    /* ignore quota / private mode */
  }
}

export function countryFromIp(): Promise<string | null> {
  const cached = getCachedCountry();
  if (cached) return Promise.resolve(cached);

  const lookups = [
    fetch('https://ipwho.is/')
      .then((response) => response.json())
      .then((data) => readCode(data?.country_code)),
    fetch('https://api.bigdatacloud.net/data/reverse-geocode-client?localityLanguage=fr')
      .then((response) => response.json())
      .then((data) => readCode(data?.countryCode)),
  ];
  return new Promise((resolve) => {
    let pending = lookups.length;
    let found = false;
    lookups.forEach((lookup) => {
      lookup
        .then((code) => {
          if (!found && code) {
            found = true;
            rememberCountry(code);
            resolve(code);
          }
        })
        .catch(() => undefined)
        .finally(() => {
          pending -= 1;
          if (pending === 0 && !found) resolve(null);
        });
    });
  });
}

/** Précharge le pays en arrière-plan pour que le paiement ne l’attende plus. */
export function warmCountryCache(): void {
  if (getCachedCountry()) return;
  void countryFromIp();
}

export function countryFromGeolocation(): Promise<string | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        const url = `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${latitude}&longitude=${longitude}&localityLanguage=fr`;
        fetch(url)
          .then((response) => response.json())
          .then((data) => {
            const code = readCode(data?.countryCode);
            rememberCountry(code);
            resolve(code);
          })
          .catch(() => resolve(null));
      },
      () => resolve(null),
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 10 * 60 * 1000 },
    );
  });
}
