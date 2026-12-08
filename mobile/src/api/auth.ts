import axios from 'axios';
import { API_BASE_URL } from '../config/api';
import { api, clearTokens, getRefreshToken, saveTokens } from './client';
import { cached, cacheInvalidate } from './cache';

export interface User {
  id: number;
  username: string;
  email: string;
  phone: string;
  first_name: string;
  last_name: string;
  full_name: string;
  company: number;
  company_name?: string;
  /** Logo de l'entreprise (URL absolue), affiché sur l'icône de profil. */
  company_logo?: string | null;
  avatar?: string | null;
  is_company_admin: boolean;
  is_active: boolean;
  permissions?: string[];
}

export interface DashboardAlertItem {
  id: number;
  name: string;
  quantity: string | number;
  min_stock: string | number;
  warehouse: string;
}

export interface DashboardData {
  revenue_today: string | number;
  revenue_month: string | number;
  sales_count_today: number;
  products_count: number;
  low_stock_count: number;
  low_stock_products: DashboardAlertItem[];
  stock_overview?: {
    products: number;
    stock_qty: string | number;
    stock_value: string | number;
    stock_age_avg: number;
    rotation: number;
    branches: number;
    warehouses: number;
    inventories: number;
    in_stock: number;
    out_of_stock: number;
    low_stock: number;
    negative_stock: number;
    over_max: number;
  };
  purchases_summary?: {
    to_validate: number;
    to_receive: number;
    partial: number;
    suppliers_count: number;
  };
  customer_orders?: {
    awaiting_payment: number;
    partial_payment: number;
    draft: number;
    customers_count: number;
  };
  alerts?: {
    automatic: number;
    untreated: number;
    to_restock: number;
    negative: number;
    over_max: number;
    low_stock: number;
    out_of_stock: number;
  };
  alert_lists?: {
    to_restock: DashboardAlertItem[];
    negative: DashboardAlertItem[];
    low_stock: DashboardAlertItem[];
  };
  charts?: {
    labels: string[];
    stock_qty: number[];
    stock_value: number[];
    purchases: number[];
    sales: number[];
    margin: number[];
  };
}

export interface OptionItem {
  id: number;
  name: string;
}

export interface ProductAttribute {
  name: string;
  values: string[];
}

export interface WholesaleTierApi {
  min_qty: string | number;
  type: 'price' | 'percent' | 'amount';
  value: string | number;
  unit_price?: string | number;
}

export interface Product {
  id: number;
  name: string;
  sku: string;
  description: string;
  category: number | null;
  category_name: string | null;
  brand: number | null;
  brand_name: string | null;
  unit: number;
  unit_name: string;
  purchase_price: string;
  sale_price: string;
  wholesale_price?: string | null;
  wholesale_min_qty?: string | number | null;
  wholesale_discount_type?: 'price' | 'percent' | 'amount';
  wholesale_discount_value?: string | null;
  /** Paliers de prix de gros (5 max), triés par quantité. */
  wholesale_tiers?: WholesaleTierApi[];
  /** Variantes boutique : tailles, couleurs… */
  attributes?: ProductAttribute[];
  packaging?: string;
  tax_rate: string;
  min_stock: string;
  max_stock: string | null;
  total_stock: string;
  image: string | null;
  images?: Array<{ id: number | null; url: string; position: number }>;
  track_batches: boolean;
  is_active: boolean;
  barcodes: Array<{
    id?: number;
    code: string;
    is_primary: boolean;
  }>;
}

export async function login(email: string, password: string) {
  const { data } = await api.post('/auth/login/', { email, password });
  await saveTokens(data.access, data.refresh);
  return data;
}

export async function register(payload: {
  company_name: string;
  email: string;
  password: string;
  password_confirm: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  address?: string;
  city?: string;
  whatsapp?: string;
  shop_slug?: string;
  wave_number?: string;
  mobile_money_operator?: string;
  mobile_money_number?: string;
  /** Pays détecté (CI, SN…) : enregistré sur l'entreprise. */
  country?: string;
  orange_money_number?: string;
  payment_timing?: string;
}) {
  const { data } = await api.post('/auth/register/', payload);
  return data;
}

export async function fetchMe(): Promise<User> {
  const { data } = await api.get('/auth/me/');
  return data;
}

export async function updateProfile(payload: {
  first_name?: string;
  last_name?: string;
  phone?: string;
}): Promise<User> {
  const { data } = await api.patch('/auth/me/', payload);
  return data;
}

export async function fetchDashboard(): Promise<DashboardData> {
  return cached('dashboard', async () => {
    const { data } = await api.get('/dashboard/');
    return data;
  }, 30_000);
}

export async function logout() {
  try {
    const refresh = await getRefreshToken();
    if (refresh) {
      await axios.post(`${API_BASE_URL}/auth/logout/`, { refresh }, { timeout: 8000 });
    }
  } catch {
    /* ignore */
  } finally {
    await clearTokens();
  }
}

export async function requestPasswordReset(email: string) {
  const { data } = await api.post('/auth/password-reset/', { email });
  return data as { message: string; reset?: { uid: string; token: string } };
}

export async function confirmPasswordReset(payload: {
  uid: string;
  token: string;
  new_password: string;
  new_password_confirm: string;
}) {
  const { data } = await api.post('/auth/password-reset/confirm/', payload);
  return data;
}

export async function fetchProducts(search?: string): Promise<Product[]> {
  const key = `products:${search || ''}`;
  return cached(key, async () => {
    const { data } = await api.get('/products/', {
      params: { search: search || undefined, page_size: 200 },
    });
    return data.results;
  }, 30_000);
}

function pageResults<T>(data: unknown): T[] {
  if (Array.isArray(data)) return data as T[];
  const results = (data as { results?: T[] } | null)?.results;
  return Array.isArray(results) ? results : [];
}

export async function fetchUnits(): Promise<OptionItem[]> {
  const { data } = await api.get('/units/', { params: { page_size: 200 } });
  return pageResults<OptionItem>(data);
}

export async function fetchCategories(): Promise<OptionItem[]> {
  const { data } = await api.get('/categories/', { params: { page_size: 200 } });
  return pageResults<OptionItem>(data);
}

export async function createCategory(name: string): Promise<OptionItem> {
  const { data } = await api.post('/categories/', { name: name.trim(), is_active: true });
  return data as OptionItem;
}

export async function fetchBrands(): Promise<OptionItem[]> {
  const { data } = await api.get('/brands/', { params: { page_size: 200 } });
  return pageResults<OptionItem>(data);
}

export async function createBrand(name: string): Promise<OptionItem> {
  const { data } = await api.post('/brands/', { name: name.trim(), is_active: true });
  return data as OptionItem;
}

export async function createProduct(payload: {
  name: string;
  sku?: string;
  description?: string;
  category?: number | null;
  category_name?: string;
  brand?: number | null;
  brand_name?: string;
  unit?: number | null;
  unit_name?: string;
  purchase_price: string;
  sale_price: string;
  wholesale_price?: string | null;
  wholesale_min_qty?: string;
  wholesale_discount_type?: 'price' | 'percent' | 'amount';
  wholesale_discount_value?: string | null;
  wholesale_tiers?: Array<{ min_qty: string; type: 'price' | 'percent' | 'amount'; value: string }>;
  attributes?: ProductAttribute[];
  tax_rate?: string;
  min_stock?: string;
  max_stock?: string;
  track_batches?: boolean;
  barcodes?: Array<{ code: string; is_primary: boolean }>;
  initial_stock?: string;
}) {
  const { data } = await api.post('/products/', payload);
  cacheInvalidate('products:');
  return data as Product;
}
