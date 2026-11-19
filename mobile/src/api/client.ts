import axios from 'axios';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { API_BASE_URL } from '../config/api';
import { cacheInvalidate } from './cache';
import {
  isAllowedWriteUrl,
  isSubscriptionExpiredError,
  isWriteLocked,
  notifySubscriptionExpired,
} from '../subscription/lock';

const TOKEN_KEY = 'stokeya_access_token';
const REFRESH_KEY = 'stokeya_refresh_token';
const USER_CACHE_KEY = 'stokeya_user_cache';
const SECURE_OPTS = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK };

let accessTokenMem: string | null | undefined;
let refreshTokenMem: string | null | undefined;
let refreshInFlight: Promise<string | null> | null = null;

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 20000,
});

/** Android / iOS : trousseau chiffré. Web / Windows : stockage du navigateur. */
const useSecureStore = Platform.OS === 'ios' || Platform.OS === 'android';

async function persistValue(key: string, value: string) {
  if (useSecureStore) {
    try {
      await SecureStore.setItemAsync(key, value, SECURE_OPTS);
      // Nettoie l'ancienne copie non chiffrée (versions précédentes de l'app).
      await AsyncStorage.removeItem(key).catch(() => undefined);
      return;
    } catch {
      /* Trousseau indisponible (rare) : repli sur AsyncStorage ci-dessous. */
    }
  }
  try {
    await AsyncStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}

async function readValue(key: string): Promise<string | null> {
  if (useSecureStore) {
    try {
      const secure = await SecureStore.getItemAsync(key);
      if (secure) return secure;
    } catch {
      /* ignore */
    }
  }
  try {
    const legacy = await AsyncStorage.getItem(key);
    // Migration : une session enregistrée en clair est déplacée dans le trousseau.
    if (legacy && useSecureStore) await persistValue(key, legacy);
    return legacy;
  } catch {
    return null;
  }
}

async function deleteValue(key: string) {
  if (useSecureStore) {
    try {
      await SecureStore.deleteItemAsync(key);
    } catch {
      /* ignore */
    }
  }
  try {
    await AsyncStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

async function readAccessToken() {
  if (accessTokenMem === undefined) {
    accessTokenMem = await readValue(TOKEN_KEY);
  }
  return accessTokenMem;
}

async function readRefreshToken() {
  if (refreshTokenMem === undefined) {
    refreshTokenMem = await readValue(REFRESH_KEY);
  }
  return refreshTokenMem;
}

function tokenExpiresAt(token: string | null | undefined): number | null {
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
  const refresh = await readRefreshToken();
  if (!refresh) return null;
  refreshInFlight = (async () => {
    try {
      const { data } = await axios.post(`${API_BASE_URL}/auth/refresh/`, { refresh }, { timeout: 20000 });
      if (data?.access) {
        accessTokenMem = data.access;
        await persistValue(TOKEN_KEY, data.access);
        if (data.refresh) {
          refreshTokenMem = data.refresh;
          await persistValue(REFRESH_KEY, data.refresh);
        }
        return data.access as string;
      }
      return null;
    } catch (err) {
      const status = (err as { response?: { status?: number } })?.response?.status;
      if (status === 401) {
        await clearTokens();
      }
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

export async function keepSessionAlive() {
  const access = await readAccessToken();
  const refresh = await readRefreshToken();
  if (!refresh) return;
  const exp = tokenExpiresAt(access);
  const soon = Date.now() + 12 * 60 * 60 * 1000;
  if (!access || !exp || exp < soon) {
    await refreshAccessToken();
  }
}

api.interceptors.request.use(async (config) => {
  const token = await readAccessToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  const method = (config.method || 'get').toLowerCase();
  const url = `${config.baseURL || ''}${config.url || ''}`;
  if (isWriteLocked() && !isAllowedWriteUrl(url, method)) {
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

export async function saveTokens(access: string, refresh: string) {
  accessTokenMem = access;
  refreshTokenMem = refresh;
  await persistValue(TOKEN_KEY, access);
  await persistValue(REFRESH_KEY, refresh);
}

export async function clearTokens() {
  accessTokenMem = null;
  refreshTokenMem = null;
  cacheInvalidate();
  await deleteValue(TOKEN_KEY);
  await deleteValue(REFRESH_KEY);
  await deleteValue(USER_CACHE_KEY);
}

export async function cacheUser(user: unknown) {
  try {
    await AsyncStorage.setItem(USER_CACHE_KEY, JSON.stringify(user));
  } catch {
    /* ignore */
  }
}

export async function readCachedUser<T>(): Promise<T | null> {
  try {
    const raw = await AsyncStorage.getItem(USER_CACHE_KEY);
    return raw ? JSON.parse(raw) as T : null;
  } catch {
    return null;
  }
}

export async function getAccessToken() {
  return readAccessToken();
}

export async function getRefreshToken() {
  return readRefreshToken();
}

export async function hasPersistedSession() {
  return Boolean((await readAccessToken()) || (await readRefreshToken()));
}
