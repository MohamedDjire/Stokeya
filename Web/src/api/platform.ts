import { api } from './client';

export type PlatformSeriesPoint = { date: string; count: number };

export interface PlatformOverview {
  generated_at: string;
  companies: {
    total: number;
    active: number;
    new_week: number;
    new_month: number;
  };
  users: {
    total: number;
    active: number;
    new_week: number;
    logins_today: number;
    logins_week: number;
  };
  traffic: {
    page_views_today: number;
    page_views_week: number;
    page_views_month: number;
    shop_views_today: number;
    shop_views_week: number;
    unique_sessions_week: number;
  };
  subscriptions: {
    by_status: {
      active: number;
      trial: number;
      suspended: number;
      cancelled: number;
    };
    by_plan: Array<{ plan: string; count: number }>;
    expiring_soon: number;
    expired: number;
  };
  payments: {
    revenue_month: string;
    revenue_total: string;
    completed_week: number;
    pending_month: number;
  };
  series: {
    page_views: PlatformSeriesPoint[];
    logins: PlatformSeriesPoint[];
    registrations: PlatformSeriesPoint[];
    shop_views: PlatformSeriesPoint[];
  };
  recent_companies: Array<{
    id: number;
    name: string;
    email: string;
    slug: string;
    is_active: boolean;
    created_at: string | null;
    subscription_status: string | null;
    plan: string | null;
    end_date: string | null;
  }>;
  recent_logins: Array<{
    at: string;
    email: string | null;
    company: string | null;
  }>;
  top_paths: Array<{ path: string; count: number }>;
}

const SESSION_KEY = 'stokeya_sid';

export function getAnalyticsSessionKey(): string {
  try {
    let key = localStorage.getItem(SESSION_KEY);
    if (!key) {
      key = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      localStorage.setItem(SESSION_KEY, key);
    }
    return key;
  } catch {
    return 'anon';
  }
}

export async function fetchPlatformOverview(): Promise<PlatformOverview> {
  const { data } = await api.get<PlatformOverview>('/dashboard/platform/overview/');
  return data;
}

export function trackPlatformEvent(
  kind: 'page_view' | 'shop_view',
  path: string,
  meta?: Record<string, unknown>,
): void {
  // Fire-and-forget — never block UI
  api
    .post('/dashboard/platform/track/', {
      kind,
      path: path.slice(0, 255),
      session_key: getAnalyticsSessionKey(),
      meta: meta || {},
    })
    .catch(() => { /* ignore */ });
}
