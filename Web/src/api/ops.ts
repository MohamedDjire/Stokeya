import axios from 'axios';
import { API_BASE_URL } from '../config/api';
import type { PlatformOverview } from './platform';

const OPS_ACCESS = 'stokeya_ops_access';
const OPS_REFRESH = 'stokeya_ops_refresh';

export const opsApi = axios.create({
  baseURL: API_BASE_URL,
  headers: { 'Content-Type': 'application/json' },
  timeout: 25000,
});

opsApi.interceptors.request.use((config) => {
  const token = localStorage.getItem(OPS_ACCESS);
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

opsApi.interceptors.response.use(
  (r) => r,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && original && !original._retry) {
      original._retry = true;
      const refresh = localStorage.getItem(OPS_REFRESH);
      if (refresh) {
        try {
          const { data } = await axios.post(`${API_BASE_URL}/auth/refresh/`, { refresh });
          localStorage.setItem(OPS_ACCESS, data.access);
          if (data.refresh) localStorage.setItem(OPS_REFRESH, data.refresh);
          original.headers.Authorization = `Bearer ${data.access}`;
          return opsApi(original);
        } catch {
          clearOpsTokens();
          if (!window.location.pathname.startsWith('/ops/login')) {
            window.location.href = '/ops/login';
          }
        }
      } else if (!window.location.pathname.startsWith('/ops/login')) {
        window.location.href = '/ops/login';
      }
    }
    return Promise.reject(error);
  },
);

export function saveOpsTokens(access: string, refresh: string) {
  localStorage.setItem(OPS_ACCESS, access);
  localStorage.setItem(OPS_REFRESH, refresh);
}

export function clearOpsTokens() {
  localStorage.removeItem(OPS_ACCESS);
  localStorage.removeItem(OPS_REFRESH);
}

export async function opsLogout() {
  const refresh = localStorage.getItem(OPS_REFRESH);
  try {
    if (refresh) {
      await axios.post(`${API_BASE_URL}/auth/logout/`, { refresh }, { timeout: 8000 });
    }
  } catch {
    /* ignore */
  } finally {
    clearOpsTokens();
  }
}

export function getOpsAccessToken() {
  return localStorage.getItem(OPS_ACCESS);
}

export interface OpsUser {
  id: number;
  email: string;
  username: string;
  full_name: string;
  phone: string;
  is_active: boolean;
  is_company_admin: boolean;
  is_superuser: boolean;
  company_id: number | null;
  company_name: string | null;
  last_login: string | null;
  date_joined: string | null;
  subscription_status: string | null;
  plan: string | null;
}

export interface OpsCompany {
  id: number;
  name: string;
  slug: string;
  email: string;
  phone: string;
  is_active: boolean;
  users_count: number;
  created_at: string | null;
  subscription_status: string | null;
  plan: string | null;
  plan_code: string | null;
  end_date: string | null;
  billing_cycle: string | null;
}

export async function opsLogin(email: string, password: string) {
  const { data } = await opsApi.post('/dashboard/platform/login/', { email, password });
  saveOpsTokens(data.access, data.refresh);
  return data.user as { id: number; email: string; full_name: string; is_superuser: boolean };
}

export async function fetchOpsOverview() {
  const { data } = await opsApi.get<PlatformOverview>('/dashboard/platform/overview/', {
    timeout: 45000,
  });
  return data;
}

export async function fetchOpsUsers(q = '') {
  const { data } = await opsApi.get<OpsUser[]>('/dashboard/platform/users/', { params: { q, limit: 200 } });
  return data;
}

export async function opsUserAction(userId: number, action: string, extra?: Record<string, unknown>) {
  const { data } = await opsApi.post<OpsUser>(`/dashboard/platform/users/${userId}/action/`, {
    action,
    ...extra,
  });
  return data;
}

export async function fetchOpsCompanies(q = '') {
  const { data } = await opsApi.get<OpsCompany[]>('/dashboard/platform/companies/', {
    params: { q, limit: 200 },
  });
  return data;
}

export async function opsCompanyAction(
  companyId: number,
  action: string,
  extra?: Record<string, unknown>,
) {
  const { data } = await opsApi.post<OpsCompany>(
    `/dashboard/platform/companies/${companyId}/action/`,
    { action, ...extra },
  );
  return data;
}
