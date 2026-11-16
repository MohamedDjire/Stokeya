import axios from 'axios';
import { API_BASE_URL } from '../config/api';
import {
  isAllowedWriteUrl,
  isSubscriptionExpiredError,
  isWriteLocked,
  notifySubscriptionExpired,
} from '../subscription/lock';

const TOKEN_KEY = 'stokeya_access_token';
const REFRESH_KEY = 'stokeya_refresh_token';
const USER_CACHE_KEY = 'stokeya_user_cache';

let refreshInFlight: Promise<string | null> | null = null;

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 20000,
});

/** Charge toutes les pages d'un endpoint DRF paginé. */
export async function fetchAllPages<T>(
  url: string,
  params?: Record<string, unknown>,
): Promise<T[]> {
  // Une seule requête large (FlexiblePagination côté backend)
  const { data } = await api.get(url, {
    params: { ...params, page: 1, page_size: 500 },
    timeout: 30000,
  });
  if (Array.isArray(data)) return data as T[];

  const items = [...((data?.results ?? []) as T[])];
  let page = 2;
  let next = data?.next as string | null | undefined;

  while (next && page <= 8) {
    const res = await api.get(url, {
      params: { ...params, page, page_size: 500 },
      timeout: 30000,
    });
    if (Array.isArray(res.data)) {
      items.push(...(res.data as T[]));
      break;
    }
    const batch = (res.data?.results ?? []) as T[];
    items.push(...batch);
    next = res.data?.next;
    if (batch.length === 0) break;
    page += 1;
  }
  return items;
}

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  const method = (config.method || 'get').toLowerCase();
  const url = `${config.baseURL || ''}${config.url || ''}`;
  const body = config.data && typeof config.data === 'object' ? config.data as Record<string, unknown> : {};
  const subscriptionCheckout = url.includes('/payments/saspay/checkout/') && !body.sale_id;
  if (isWriteLocked() && !isAllowedWriteUrl(url, method) && !subscriptionCheckout) {
    notifySubscriptionExpired();
    return Promise.reject(new axios.CanceledError('subscription_expired'));
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && original && !original._retry) {
      original._retry = true;
      const access = await refreshAccessToken();
      if (access) {
        original.headers.Authorization = `Bearer ${access}`;
        return api(original);
      }
    }
    if (isSubscriptionExpiredError(error)) {
      notifySubscriptionExpired();
    }
    return Promise.reject(error);
  },
);

function tokenExpiresAt(token: string | null): number | null {
  if (!token) return null;
  try {
    const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
    return typeof payload.exp === 'number' ? payload.exp * 1000 : null;
  } catch {
    return null;
  }
}

export async function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;
  const refresh = localStorage.getItem(REFRESH_KEY);
  if (!refresh) return null;
  refreshInFlight = (async () => {
    try {
      const { data } = await axios.post(`${API_BASE_URL}/auth/refresh/`, { refresh }, { timeout: 20000 });
      if (data?.access) {
        localStorage.setItem(TOKEN_KEY, data.access);
        if (data.refresh) localStorage.setItem(REFRESH_KEY, data.refresh);
        return data.access as string;
      }
      return null;
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 401) {
        clearTokens();
      }
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

export async function keepSessionAlive() {
  const access = localStorage.getItem(TOKEN_KEY);
  const refresh = localStorage.getItem(REFRESH_KEY);
  if (!refresh) return;
  const exp = tokenExpiresAt(access);
  const soon = Date.now() + 12 * 60 * 60 * 1000;
  if (!access || !exp || exp < soon) {
    await refreshAccessToken();
  }
}

export function startSessionKeepAlive() {
  const tick = () => { void keepSessionAlive(); };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') tick();
  });
  window.addEventListener('focus', tick);
  window.setInterval(tick, 6 * 60 * 60 * 1000);
}

export function saveTokens(access: string, refresh: string) {
  localStorage.setItem(TOKEN_KEY, access);
  localStorage.setItem(REFRESH_KEY, refresh);
}

export function clearTokens() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(REFRESH_KEY);
  localStorage.removeItem(USER_CACHE_KEY);
}

export function cacheUser(user: unknown) {
  try {
    localStorage.setItem(USER_CACHE_KEY, JSON.stringify(user));
  } catch {
    /* ignore */
  }
}

export function readCachedUser<T>(): T | null {
  try {
    const raw = localStorage.getItem(USER_CACHE_KEY);
    return raw ? JSON.parse(raw) as T : null;
  } catch {
    return null;
  }
}

export function getAccessToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function getRefreshToken() {
  return localStorage.getItem(REFRESH_KEY);
}

export function hasPersistedSession() {
  return Boolean(getAccessToken() || getRefreshToken());
}

export function getApiErrorCode(error: unknown): string | null {
  const data = (error as { response?: { data?: { code?: unknown } } })?.response?.data;
  return typeof data?.code === 'string' ? data.code : null;
}

export function getApiErrorMessage(error: unknown, fallback = 'Une erreur est survenue.'): string {
  const err = error as {
    response?: { data?: unknown; status?: number };
    message?: string;
  };
  const data = err.response?.data;
  if (!err.response) {
    if (axios.isCancel(err) || (err as { code?: string }).code === 'ERR_CANCELED') {
      return '';
    }
    const code = (err as { code?: string }).code;
    if (code === 'ECONNABORTED' || code === 'ETIMEDOUT') {
      return 'Le serveur met trop de temps à répondre. Réessayez dans un instant.';
    }
    return 'Impossible de joindre le serveur. Vérifiez votre connexion.';
  }
  if (typeof data === 'string') {
    const trimmed = data.trim();
    if (/^<!DOCTYPE|<html/i.test(trimmed) || trimmed.includes('<title>')) {
      return fallback;
    }
    return trimmed.length > 280 ? fallback : trimmed;
  }
  if (data && typeof data === 'object') {
    const record = data as Record<string, unknown>;
    if (typeof record.detail === 'string') return record.detail;
    const firstKey = Object.keys(record)[0];
    if (firstKey) {
      const val = record[firstKey];
      if (Array.isArray(val)) return `${firstKey}: ${val[0]}`;
      if (typeof val === 'string') return val;
    }
  }
  return fallback;
}
