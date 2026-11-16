import { API_BASE_URL } from '../config/api';

/** Incrémenter si le CDN a mis en cache d’anciennes 404 /media/. */
const MEDIA_CACHE_BUST = '2';

/** Construit une URL absolue pour /media/... ou chemins relatifs. */
export function mediaUrl(path: string | null | undefined): string | undefined {
  if (!path) return undefined;
  let url = path;
  if (!(url.startsWith('http://') || url.startsWith('https://') || url.startsWith('blob:'))) {
    const origin = API_BASE_URL.replace(/\/api\/v1\/?$/, '');
    url = `${origin}${url.startsWith('/') ? '' : '/'}${url}`;
  }
  // Passe en HTTPS seulement si la page l’est (évite le mixed content en production)
  // — en local (http://localhost), forcer HTTPS cassait toutes les images.
  const pageIsHttps = typeof window !== 'undefined' && window.location.protocol === 'https:';
  if (pageIsHttps && url.startsWith('http://')) {
    url = `https://${url.slice('http://'.length)}`;
  }
  if (url.startsWith('blob:')) return url;
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}v=${MEDIA_CACHE_BUST}`;
}
