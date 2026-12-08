/**
 * Opérateurs Mobile Money de la région (Afrique de l'Ouest et du Centre, + Est).
 * Les codes correspondent à `shops.MobileMoneyOperator` côté serveur.
 */
export type OperatorCode =
  | 'wave' | 'orange_money' | 'mtn_money' | 'moov_money' | 'free_money' | 'wizall'
  | 'airtel_money' | 'mpesa' | 'celtiis_cash' | 'tmoney' | 'djamo' | 'card';

export type Operator = {
  code: OperatorCode;
  label: string;
  /** Pays où l'opérateur est présent (affiché sous le nom). */
  countries: string;
  /** Couleurs de marque utilisées pour l'emblème. */
  bg: string;
  fg: string;
  /** Texte de l'emblème quand aucun logo officiel n'est fourni. */
  mark: string;
};

export const OPERATORS: Record<OperatorCode, Operator> = {
  wave: { code: 'wave', label: 'Wave', countries: 'Sénégal, Côte d’Ivoire, Mali, Burkina', bg: '#1DC8F2', fg: '#fff', mark: 'W' },
  orange_money: { code: 'orange_money', label: 'Orange Money', countries: 'Sénégal, Côte d’Ivoire, Mali, Burkina, Cameroun, Guinée', bg: '#FF7900', fg: '#fff', mark: 'OM' },
  mtn_money: { code: 'mtn_money', label: 'MTN MoMo', countries: 'Côte d’Ivoire, Bénin, Cameroun, Guinée, Ghana', bg: '#FFCB05', fg: '#000', mark: 'MTN' },
  moov_money: { code: 'moov_money', label: 'Moov Money', countries: 'Côte d’Ivoire, Bénin, Togo, Burkina, Mali, Niger', bg: '#0067B1', fg: '#fff', mark: 'moov' },
  free_money: { code: 'free_money', label: 'Free Money', countries: 'Sénégal', bg: '#CD1E25', fg: '#fff', mark: 'free' },
  wizall: { code: 'wizall', label: 'Wizall Money', countries: 'Sénégal, Côte d’Ivoire, Mali', bg: '#00A3E0', fg: '#fff', mark: 'wiz' },
  airtel_money: { code: 'airtel_money', label: 'Airtel Money', countries: 'Niger, Tchad, RD Congo, Congo, Gabon', bg: '#E40000', fg: '#fff', mark: 'airtel' },
  mpesa: { code: 'mpesa', label: 'M-Pesa', countries: 'RD Congo, Kenya, Tanzanie', bg: '#4CB848', fg: '#fff', mark: 'M-PESA' },
  celtiis_cash: { code: 'celtiis_cash', label: 'Celtiis Cash', countries: 'Bénin', bg: '#5B2D8E', fg: '#FFD200', mark: 'celtiis' },
  tmoney: { code: 'tmoney', label: 'T-Money (Togocel)', countries: 'Togo', bg: '#FFD100', fg: '#00529B', mark: 'T' },
  djamo: { code: 'djamo', label: 'Djamo', countries: 'Côte d’Ivoire, Sénégal', bg: '#14142B', fg: '#F9D648', mark: 'dj' },
  card: { code: 'card', label: 'Carte bancaire', countries: 'Visa, Mastercard', bg: '#0B1F3A', fg: '#fff', mark: 'CB' },
};

/** Liste proposée sous « Mobile Money » (Wave a son propre champ). */
export const MOBILE_MONEY_CHOICES: OperatorCode[] = [
  'orange_money', 'mtn_money', 'moov_money', 'free_money', 'wizall',
  'airtel_money', 'mpesa', 'celtiis_cash', 'tmoney', 'djamo',
];

/** Associe un code de réseau SasPay (orange_ci, mtn_bj…) ou un libellé à un opérateur. */
export function operatorFor(codeOrLabel: string | null | undefined): Operator | null {
  const raw = (codeOrLabel || '').toLowerCase();
  if (!raw) return null;
  if (raw in OPERATORS) return OPERATORS[raw as OperatorCode];
  const head = raw.replace(/[^a-z]/g, ' ').trim().split(/\s+/)[0];
  const map: Record<string, OperatorCode> = {
    wave: 'wave', orange: 'orange_money', mtn: 'mtn_money', moov: 'moov_money', free: 'free_money',
    freemoney: 'free_money', wizall: 'wizall', airtel: 'airtel_money', mpesa: 'mpesa', m: 'mpesa',
    celtiis: 'celtiis_cash', togocel: 'tmoney', tmoney: 'tmoney', t: 'tmoney', djamo: 'djamo', card: 'card', carte: 'card',
  };
  return map[head] ? OPERATORS[map[head]] : null;
}
