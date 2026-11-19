import { api } from './client';

/** Statuts réels du serveur (cycle B2B) + anciens statuts lus en compatibilité. */
export const SHOP_ORDER_STATUS_LABELS: Record<string, string> = {
  pending: 'En attente',
  validated: 'Validée',
  preparing: 'En préparation',
  ready: 'Prête',
  delivered: 'Livrée',
  completed: 'Terminée',
  cancelled: 'Annulée',
  received: 'En attente',
  accepted: 'Validée',
  shipped: 'Prête',
  delivering: 'En livraison',
  refused: 'Annulée',
};

/** Filtres proposés dans la liste. */
export const SHOP_ORDER_STATUS_OPTIONS: Array<[string, string]> = [
  ['pending', 'En attente'],
  ['validated', 'Validées'],
  ['preparing', 'En préparation'],
  ['ready', 'Prêtes'],
  ['delivered', 'Livrées'],
  ['completed', 'Terminées'],
  ['cancelled', 'Annulées'],
];

export type OrderTone = 'warning' | 'info' | 'primary' | 'success' | 'error' | 'neutral';

export const SHOP_ORDER_TONE: Record<string, OrderTone> = {
  pending: 'warning', received: 'warning',
  validated: 'info', accepted: 'info',
  preparing: 'primary',
  ready: 'success', shipped: 'success', delivering: 'success',
  delivered: 'success', completed: 'neutral',
  cancelled: 'error', refused: 'error',
};

/** Transitions autorisées par le serveur (identiques au web). */
export const SHOP_ORDER_NEXT: Record<string, string[]> = {
  pending: ['validated', 'cancelled'],
  validated: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['delivered', 'cancelled'],
  delivered: ['completed'],
  received: ['validated', 'cancelled'],
  accepted: ['preparing', 'cancelled'],
};

/** Libellé d'action pour passer à un statut. */
export const SHOP_ORDER_ACTION: Record<string, { label: string; icon: string }> = {
  validated: { label: 'Valider la commande', icon: 'check-circle-outline' },
  preparing: { label: 'Commencer la préparation', icon: 'package-variant' },
  ready: { label: 'Marquer prête', icon: 'check-all' },
  delivered: { label: 'Marquer livrée', icon: 'truck-check-outline' },
  completed: { label: 'Clôturer', icon: 'flag-checkered' },
  cancelled: { label: 'Annuler', icon: 'close-circle-outline' },
};

export const UNTREATED_STATUSES = ['pending', 'received'];
export const isUntreated = (status?: string) => UNTREATED_STATUSES.includes(status || '');

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  cod: 'Paiement à la livraison',
  wave: 'Wave',
  orange_money: 'Orange Money',
};

export const PAYMENT_STATUS_LABELS: Record<string, string> = {
  unpaid: 'Non payé',
  pending: 'Paiement en attente',
  paid: 'Payé',
};

export const DELIVERY_LABELS: Record<string, string> = {
  home: 'Livraison à domicile',
  delivery: 'Livraison à domicile',
  pickup: 'Retrait en boutique',
  express: 'Livraison express',
  relay: 'Point relais',
};

export const isPickup = (method?: string) => method === 'pickup';

export interface ShopOrderItem {
  id: number;
  product: number;
  product_name: string;
  sku: string;
  barcode: string;
  packaging: string;
  location_hint: string;
  quantity: string;
  unit_price: string;
  discount: string;
  tax_rate: string;
  total: string;
  options?: Record<string, string>;
}

export interface ShopOrder {
  id: number;
  reference: string;
  branch?: number;
  branch_name?: string;
  status: string;
  status_display?: string;
  customer_name: string;
  customer_phone: string;
  first_name?: string;
  last_name?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  city?: string;
  commune?: string;
  quartier?: string;
  address?: string;
  landmark?: string;
  comment?: string;
  client_note?: string;
  adjustment_note?: string;
  requires_client_approval?: boolean;
  delivery_method?: string;
  payment_method?: string;
  payment_status?: string;
  payment_reference?: string;
  sale?: number | null;
  subtotal?: string;
  delivery_fee?: string;
  discount_amount?: string;
  tax_amount?: string;
  total: string;
  items?: ShopOrderItem[];
  items_count: number;
  total_quantity?: string;
  stock_reserved?: boolean;
  stock_deducted?: boolean;
  status_history?: Array<{ status: string; at: string; by?: string; note?: string }>;
  created_at: string;
  updated_at?: string;
}

function normalize(o: ShopOrder): ShopOrder {
  return {
    ...o,
    customer_name: o.customer_name || `${o.first_name || ''} ${o.last_name || ''}`.trim() || o.phone || 'Client',
    customer_phone: o.customer_phone || o.phone || '',
  };
}

export async function fetchShopOrders(params?: { status?: string; branch?: number }): Promise<ShopOrder[]> {
  const { data } = await api.get('/shop-orders/', { params });
  return ((data.results ?? data) as ShopOrder[]).map(normalize);
}

export async function fetchShopOrder(id: number): Promise<ShopOrder> {
  const { data } = await api.get(`/shop-orders/${id}/`);
  return normalize(data);
}

export async function fetchPendingShopOrdersCount(): Promise<number> {
  const { data } = await api.get('/shop-orders/pending-count/');
  return Number(data.count) || 0;
}

export async function updateShopOrderStatus(id: number, status: string): Promise<ShopOrder> {
  const { data } = await api.post(`/shop-orders/${id}/update-status/`, { status });
  return normalize(data);
}

export async function markShopOrderPaid(id: number, payment_reference?: string): Promise<ShopOrder> {
  const { data } = await api.post(`/shop-orders/${id}/mark-paid/`, { payment_reference: payment_reference || '' });
  return normalize(data);
}

export async function updateShopOrderItems(
  id: number,
  items: Array<{ product_id: number; quantity: number; unit_price: number; discount: number; options?: Record<string, string> }>,
): Promise<ShopOrder> {
  const { data } = await api.post(`/shop-orders/${id}/update-items/`, { items, notify_client: true });
  return normalize(data);
}

export interface PickingList {
  reference: string;
  customer: string;
  status: string;
  lines: Array<{ product_name: string; sku: string; quantity: string; location: string; packaging: string; options?: Record<string, string> }>;
}

export async function fetchPickingList(id: number): Promise<PickingList> {
  const { data } = await api.get(`/shop-orders/${id}/picking-list/`);
  return data as PickingList;
}

/* ───── Variantes (taille, couleur…) ───── */

export function formatItemOptions(options?: Record<string, string> | null): string {
  if (!options || typeof options !== 'object') return '';
  return Object.values(options).map((v) => String(v ?? '').trim()).filter(Boolean).join(' / ');
}

/** Anciennes commandes : « Options: Boubou (Couleur: Rouge, Taille: XL) | … » dans la note. */
function parseOptionsNote(note?: string | null): Record<string, Record<string, string>> {
  if (!note) return {};
  const match = note.match(/Options:\s*(.+)$/im);
  if (!match) return {};
  const byProduct: Record<string, Record<string, string>> = {};
  for (const part of match[1].split('|')) {
    const piece = part.trim().match(/^(.+?)\s*\((.+)\)\s*$/);
    if (!piece) continue;
    const opts: Record<string, string> = {};
    for (const pair of piece[2].split(',')) {
      const sep = pair.indexOf(':');
      if (sep < 0) continue;
      const value = pair.slice(sep + 1).trim();
      if (value) opts[pair.slice(0, sep).trim()] = value;
    }
    if (Object.keys(opts).length) byProduct[piece[1].trim()] = opts;
  }
  return byProduct;
}

export function stripOptionsNote(note?: string | null): string {
  return note ? note.replace(/\n?Options:\s*.+$/gim, '').trim() : '';
}

export function optionsForItem(item: ShopOrderItem, note?: string | null): Record<string, string> {
  if (item.options && Object.keys(item.options).length) return item.options;
  return parseOptionsNote(note)[item.product_name] || {};
}

/** Adresse lisible sur une ou deux lignes. */
export function orderAddress(o: ShopOrder): string {
  return [o.address, o.quartier, o.commune, o.city].map((x) => (x || '').trim()).filter(Boolean).join(', ');
}
