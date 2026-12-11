import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { api, getAccessToken } from './client';
import { appendFile } from './upload';
import { cacheInvalidate } from './cache';
import { API_BASE_URL } from '../config/api';
import type { Product } from './auth';

export interface ImportResult {
  created: number;
  skipped: number;
  total_rows: number;
  errors: string[];
}

export interface PickedFile {
  uri: string;
  name: string;
  mimeType?: string;
  file?: Blob;
}

export interface PickedImage {
  uri: string;
  name?: string;
  mimeType?: string;
  /** Fichier fourni par le navigateur (web / Windows). */
  file?: Blob;
}

export async function fetchProductByBarcode(code: string): Promise<Product> {
  const { data } = await api.get(`/products/by-barcode/${encodeURIComponent(code)}/`);
  return data;
}

export interface TraceabilityStockLevel {
  warehouse_id: number;
  warehouse_name: string;
  branch_name: string;
  quantity: string;
}

export interface TraceabilityMovement {
  id: number;
  warehouse_name: string;
  movement_type: string;
  quantity: string;
  reference: string;
  notes: string;
  created_by: string | null;
  created_at: string;
}

export interface ProductTraceability {
  product: Product;
  stock_levels: TraceabilityStockLevel[];
  batches: Array<{
    id: number;
    product: number;
    product_name: string;
    product_sku: string;
    batch_number: string;
    expiry_date: string | null;
    quantity: string;
    created_at: string;
    updated_at: string;
  }>;
  movements: TraceabilityMovement[];
}

export async function fetchProductTraceability(productId: number): Promise<ProductTraceability> {
  const { data } = await api.get(`/products/${productId}/traceability/`);
  return data;
}

export async function fetchProduct(id: number): Promise<Product> {
  const { data } = await api.get(`/products/${id}/`);
  return data as Product;
}

export async function updateProduct(id: number, payload: Record<string, unknown>) {
  const { data } = await api.patch(`/products/${id}/`, payload);
  cacheInvalidate('products:');
  return data as Product;
}

export async function deleteProduct(id: number) {
  await api.delete(`/products/${id}/`);
  cacheInvalidate('products:');
}

export async function importProducts(file: PickedFile): Promise<ImportResult> {
  const form = new FormData();
  await appendFile(form, 'file', {
    uri: file.uri, name: file.name, type: file.mimeType || 'application/octet-stream', webFile: file.file,
  });

  const { data } = await api.post('/products/import/', form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
  });
  return data as ImportResult;
}

export async function uploadProductImage(id: number, image: PickedImage): Promise<Product> {
  const form = new FormData();
  const name = image.name || `product-${id}.jpg`;
  await appendFile(form, 'image', { uri: image.uri, name, type: image.mimeType || 'image/jpeg', webFile: image.file });

  const { data } = await api.post(`/products/${id}/upload-image/`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
  });
  return data as Product;
}

export async function addProductGalleryImage(id: number, image: PickedImage): Promise<Product> {
  const form = new FormData();
  const name = image.name || `product-${id}-gallery.jpg`;
  await appendFile(form, 'image', { uri: image.uri, name, type: image.mimeType || 'image/jpeg', webFile: image.file });
  const { data } = await api.post(`/products/${id}/gallery/`, form, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 60000,
  });
  return data as Product;
}

export async function deleteProductGalleryImage(id: number, imageId: number): Promise<Product> {
  const { data } = await api.delete(`/products/${id}/gallery/${imageId}/`);
  return data as Product;
}

export async function reorderProductGallery(id: number, ids: number[]): Promise<Product> {
  const { data } = await api.post(`/products/${id}/gallery/reorder/`, { ids });
  return data as Product;
}

export const IMPORT_TEMPLATE_URL = `${API_BASE_URL}/products/import-template/`;

const TEMPLATE_NAME = 'modele_produits_stokeya.csv';

/**
 * Télécharge le modèle d'import avec la session de l'utilisateur.
 * (Ouvrir le lien dans le navigateur échouait : la page demande d'être connecté.)
 * Android : enregistré dans le dossier choisi (Téléchargements…) ; sinon menu de partage.
 */
export async function downloadImportTemplate(): Promise<'saved' | 'shared' | 'cancelled'> {
  const token = await getAccessToken();
  const headers = token ? { Authorization: `Bearer ${token}` } : undefined;

  if (Platform.OS === 'web') {
    const res = await fetch(IMPORT_TEMPLATE_URL, { headers });
    if (!res.ok) throw new Error('Téléchargement du modèle impossible.');
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url;
    a.download = TEMPLATE_NAME;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    return 'saved';
  }

  const tmp = `${FileSystem.cacheDirectory}${TEMPLATE_NAME}`;
  const result = await FileSystem.downloadAsync(IMPORT_TEMPLATE_URL, tmp, { headers });
  if (result.status !== 200) throw new Error('Téléchargement du modèle impossible. Vérifiez votre connexion.');

  if (Platform.OS === 'android') {
    const saf = FileSystem.StorageAccessFramework;
    const perm = await saf.requestDirectoryPermissionsAsync();
    if (perm.granted) {
      const content = await FileSystem.readAsStringAsync(result.uri);
      const target = await saf.createFileAsync(perm.directoryUri, TEMPLATE_NAME.replace(/\.csv$/, ''), 'text/csv');
      await FileSystem.writeAsStringAsync(target, content);
      return 'saved';
    }
  }
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(result.uri, { mimeType: 'text/csv', dialogTitle: 'Modèle d’import Stokeya', UTI: 'public.comma-separated-values-text' });
    return 'shared';
  }
  return 'cancelled';
}
