import { api } from './client';
import { appendFile } from './upload';
import { Share } from 'react-native';

export interface Branch {
  id: number;
  name: string;
  address: string;
  phone: string;
  is_active: boolean;
  is_main: boolean;
  site_type?: string;
  created_at: string;
}

export interface Warehouse {
  id: number;
  branch: number;
  branch_name: string;
  name: string;
  is_default: boolean;
  is_active: boolean;
  is_pos_stock: boolean;
  locations_count?: number;
}

export type PaymentTiming = 'on_delivery' | 'before_delivery' | 'both';

export interface OnlineShop {
  id: number;
  slug: string;
  code: string;
  enabled: boolean;
  name: string;
  description: string;
  logo?: string | null;
  /** Logo affiché (logo boutique, sinon celui de l'entreprise). */
  logo_url?: string | null;
  cover_image?: string | null;
  /** Flou de la couverture (0 à 20). */
  cover_blur?: number;
  /** Assombrissement de la couverture (0 à 90 %). */
  cover_overlay?: number;
  primary_color: string;
  secondary_color: string;
  phone: string;
  whatsapp: string;
  address?: string;
  maps_url?: string;
  hours: string;
  social_facebook?: string;
  social_instagram?: string;
  social_tiktok?: string;
  terms_of_sale?: string;
  return_policy?: string;
  show_prices: boolean;
  show_stock: boolean;
  payment_timing?: PaymentTiming;
  wave_number?: string;
  orange_money_number?: string;
  mobile_money_operator?: string;
  mobile_money_number?: string;
  accept_cod?: boolean;
  accept_wave?: boolean;
  accept_orange_money?: boolean;
  fulfillment_branch?: number;
  fulfillment_branch_name: string;
  company_name?: string;
  shop_url: string;
  short_url: string;
  feature_available?: boolean;
}

export async function fetchBranches(): Promise<Branch[]> {
  const { data } = await api.get('/branches/');
  return data.results ?? data;
}

export async function createBranch(payload: Partial<Branch>) {
  const { data } = await api.post('/branches/', payload);
  return data as Branch;
}

export async function updateBranch(id: number, payload: Partial<Branch>) {
  const { data } = await api.patch(`/branches/${id}/`, payload);
  return data as Branch;
}

export async function fetchWarehouses(): Promise<Warehouse[]> {
  const { data } = await api.get('/warehouses/');
  return data.results ?? data;
}

export async function fetchWarehousesList(): Promise<Warehouse[]> {
  return fetchWarehouses();
}

export async function createWarehouse(payload: Partial<Warehouse>) {
  const { data } = await api.post('/warehouses/', payload);
  return data as Warehouse;
}

export async function updateWarehouse(id: number, payload: Partial<Warehouse>) {
  const { data } = await api.patch(`/warehouses/${id}/`, payload);
  return data as Warehouse;
}

export async function fetchOnlineShop(): Promise<OnlineShop> {
  const { data } = await api.get('/online-shop/');
  return data;
}

export async function updateOnlineShop(payload: Partial<OnlineShop> | FormData): Promise<OnlineShop> {
  const isForm = typeof FormData !== 'undefined' && payload instanceof FormData;
  const { data } = await api.patch(
    '/online-shop/',
    payload,
    isForm ? { headers: { 'Content-Type': 'multipart/form-data' }, timeout: 120000 } : undefined,
  );
  return data;
}

/** Envoie le logo ou la photo de couverture choisie dans la galerie. */
export async function uploadOnlineShopImage(
  field: 'logo' | 'cover_image',
  image: { uri: string; mimeType?: string; name?: string; file?: Blob },
): Promise<OnlineShop> {
  const form = new FormData();
  const fallback = field === 'logo' ? 'logo.png' : 'couverture.jpg';
  await appendFile(form, field, {
    uri: image.uri,
    name: image.name || fallback,
    type: image.mimeType || 'image/jpeg',
    webFile: image.file,
  });
  return updateOnlineShop(form);
}

export async function removeOnlineShopImage(field: 'logo' | 'cover_image'): Promise<OnlineShop> {
  return updateOnlineShop({ [field]: null } as Partial<OnlineShop>);
}

/** Lien public complet de la boutique. */
export function shopPublicLink(shop: OnlineShop, origin = 'https://stokeya.com') {
  return shop.shop_url?.startsWith('http') ? shop.shop_url : `${origin}${shop.shop_url || ''}`;
}

export async function shareShopLink(shop: OnlineShop, origin = 'https://stokeya.com') {
  const link = shopPublicLink(shop, origin);
  await Share.share({ message: `Découvrez notre boutique : ${link}` });
}
