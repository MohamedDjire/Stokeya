import { api } from './client';

export interface CartItem {
  product_id: number;
  name: string;
  quantity: string;
  unit_price: string;
  total: number;
}

export interface Sale {
  id: number;
  reference: string;
  total: string;
  payment_status: string;
  items: Array<{
    id: number;
    product: number;
    product_name: string;
    quantity: string;
    unit_price: string;
    total: string;
  }>;
  payments: Array<{
    method: string;
    operator?: string;
    amount: string;
    status: string;
  }>;
  created_at: string;
  subtotal?: string;
  tax_amount?: string;
  discount_amount?: string;
  notes?: string;
  customer_name?: string;
  seller_name?: string;
  branch_name?: string;
  status?: string;
  /** 'pos' : caisse · 'shop' : commande de la boutique en ligne. */
  channel?: 'pos' | 'shop';
  payment_method?: string;
  payment_operator?: string;
}

export type CheckoutPayload = {
  branch_id: number;
  warehouse_id?: number;
  customer_id?: number;
  cash_register_id?: number;
  payment_method: 'cash' | 'mobile_money' | 'card' | 'credit';
  items: Array<{ product_id: number; quantity: string; unit_price?: string }>;
  /** Opérateur Mobile Money encaissé au comptoir (wave, orange_money…) : vente payée. */
  payment_operator?: string;
  discount_amount?: string;
  discount_reason?: string;
  notes?: string;
  is_offline?: boolean;
  client_reference?: string;
};

export async function checkoutSale(payload: CheckoutPayload): Promise<Sale> {
  const { data } = await api.post('/sales/checkout/', payload);
  return data;
}

export type SyncSaleResult = {
  client_reference: string;
  ok: boolean;
  detail?: string | Record<string, unknown>;
  sale?: Sale;
};

export async function syncOfflineSales(sales: CheckoutPayload[]) {
  const { data } = await api.post('/sales/sync/', { sales });
  return data as { synced: number; total: number; results: SyncSaleResult[] };
}

export async function fetchSaleReceipt(saleId: number) {
  const { data } = await api.get(`/sales/${saleId}/receipt/`);
  return data as { reference: string; html: string; total: string };
}

export async function createWaveCheckout(saleId: number) {
  const { data } = await api.post('/payments/wave/checkout/', { sale_id: saleId });
  return data as { checkout: { wave_launch_url: string }; sale: Sale };
}

export type SalesQuery = {
  page?: number;
  channel?: 'pos' | 'shop';
  date_from?: string;
  date_to?: string;
  search?: string;
};

/** Historique paginé de toutes les ventes (caisse + boutique en ligne). */
export async function fetchSalesPage(query: SalesQuery = {}) {
  const { data } = await api.get('/sales/', { params: { page_size: 30, ...query } });
  return {
    results: (data.results ?? data) as Sale[],
    count: Number(data.count ?? (data.results ?? data).length) || 0,
    hasMore: Boolean(data.next),
  };
}

export async function fetchSales() {
  const { data } = await api.get('/sales/');
  return data.results as Sale[];
}

export async function fetchBranches() {
  const { data } = await api.get('/branches/');
  return data.results as Array<{ id: number; name: string }>;
}
