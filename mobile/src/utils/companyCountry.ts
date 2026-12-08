import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { fetchCompany, updateCompany } from '../api/company';
import { knownCountry } from '../payments/operators';
import { detectCountry } from './detectCountry';

const synced = (companyId: number) => `stokeya.countrySynced.${companyId}`;

/**
 * Les entreprises créées avant la détection du pays ont toutes « SN » par défaut.
 * Une seule fois par entreprise, l'app de l'administrateur corrige le pays d'après
 * la position réseau, pour n'afficher que les opérateurs Mobile Money du bon pays.
 */
export async function syncCompanyCountryOnce(user: { company: number; is_company_admin: boolean } | null) {
  if (!user?.is_company_admin || !user.company) return;
  const key = synced(user.company);
  try {
    if (await AsyncStorage.getItem(key)) return;
    const [company, detected] = await Promise.all([fetchCompany(), detectCountry()]);
    if (!detected) return; // on réessaiera au prochain démarrage
    if (knownCountry(company.country) !== detected) await updateCompany({ country: detected });
    await AsyncStorage.setItem(key, detected);
  } catch {
    // hors ligne : prochain démarrage
  }
}

let memo: string | null = null;

/** Pays de l'entreprise (mémorisé pour la session). */
export function useCompanyCountry(): string {
  const [code, setCode] = useState(memo || '');
  useEffect(() => {
    let alive = true;
    fetchCompany()
      .then((c) => {
        memo = knownCountry(c.country);
        if (alive) setCode(memo);
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);
  return code;
}
