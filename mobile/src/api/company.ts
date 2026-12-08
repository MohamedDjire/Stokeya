import { api } from './client';
import { appendFile, type UploadFile } from './upload';

export interface Company {
  id: number;
  name: string;
  slug: string;
  logo: string | null;
  email: string;
  phone: string;
  address: string;
  country: string;
  currency: string;
  tax_rate: string;
  is_active: boolean;
}

export async function fetchCompany(): Promise<Company> {
  const { data } = await api.get('/company/me/');
  return data;
}

export async function updateCompany(payload: Partial<Company>): Promise<Company> {
  const { data } = await api.patch('/company/me/', payload);
  return data;
}

/** Envoie le logo de l'entreprise (repris aussi par la boutique en ligne). */
export async function uploadCompanyLogo(file: UploadFile): Promise<Company> {
  const form = new FormData();
  await appendFile(form, 'logo', file);
  const { data } = await api.post('/company/me/logo/', form, { headers: { 'Content-Type': 'multipart/form-data' } });
  return data;
}
