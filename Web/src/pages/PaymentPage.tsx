import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Typography,
} from '@mui/material';
import PageHeader from '../components/PageHeader';
import PlanPricingCards from '../components/PlanPricingCards';
import {
  createSalePayment,
} from '../api/payments';
import { useAppSelector } from '../store/hooks';
import { changePlan, fetchPlans, type Plan } from '../api/subscription';
import { fetchSale } from '../api/sales';
import { getApiErrorMessage } from '../api/client';
import { useLocale } from '../locale/useLocale';
import { getCachedCountry, warmCountryCache } from '../utils/detectCountry';
import { launchSubscriptionPayment } from '../utils/launchSubscriptionPayment';

type PaymentMode = 'sale' | 'subscription';

export default function PaymentPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { saleId } = useParams();
  const [searchParams] = useSearchParams();
  const { tr, version } = useLocale();
  void version;
  const accountPhone = useAppSelector((state) => state.auth.user?.phone || '');
  const mode: PaymentMode = location.pathname.includes('/payment/subscription') ? 'subscription' : 'sale';

  const planFromUrl = searchParams.get('plan') || '';
  const billingCycle = (searchParams.get('cycle') || 'monthly') as 'monthly' | 'annual';
  const monthsParam = Number(searchParams.get('months') || (billingCycle === 'annual' ? 12 : 1));
  const months = [1, 12].includes(monthsParam) ? monthsParam : 1;

  const [plans, setPlans] = useState<Plan[]>([]);
  const [loading, setLoading] = useState(true);
  const [redirecting, setRedirecting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [paid, setPaid] = useState(false);
  const autoStarted = useRef(false);
  const attemptKey = `stokeya_pay_attempt_${mode}_${saleId || planFromUrl || 'none'}_${months}`;

  const clearRedirecting = useCallback(() => {
    setRedirecting(false);
  }, []);

  // Au retour depuis SasPay (bouton retour / BFCache), ne pas rester bloqué sur « Ouverture… ».
  // Ne touche pas à `loading` pour éviter un écran vide pendant le chargement initial.
  useEffect(() => {
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) clearRedirecting();
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') clearRedirecting();
    };
    window.addEventListener('pageshow', onPageShow);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('focus', clearRedirecting);
    return () => {
      window.removeEventListener('pageshow', onPageShow);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('focus', clearRedirecting);
    };
  }, [clearRedirecting]);

  const openSubscriptionPay = useCallback(async (planCode: string, payMonths: number) => {
    setRedirecting(true);
    setError(null);
    try {
      sessionStorage.setItem(attemptKey, '1');
      await launchSubscriptionPayment({
        planCode,
        months: payMonths,
        phone: accountPhone,
      });
      // Si le navigateur n’a pas quitté la page, on réaffiche l’écran.
      clearRedirecting();
    } catch (err) {
      setError(getApiErrorMessage(err, tr('Impossible d’ouvrir la page de paiement.')));
      clearRedirecting();
    }
  }, [accountPhone, attemptKey, clearRedirecting, tr]);

  const openSalePay = useCallback(async () => {
    if (!saleId) return;
    setRedirecting(true);
    setError(null);
    try {
      warmCountryCache();
      const country = getCachedCountry();
      const session = await createSalePayment(Number(saleId), 'hosted', accountPhone, '', country);
      const url = session.checkout.launch_url || session.checkout.wave_launch_url;
      if (!url) {
        setError(tr('La page de paiement n’a pas pu s’ouvrir. Réessayez.'));
        clearRedirecting();
        return;
      }
      sessionStorage.setItem(attemptKey, '1');
      window.location.assign(url);
      // Filet de sécurité si le navigateur conserve la page.
      window.setTimeout(() => clearRedirecting(), 1200);
    } catch (err) {
      setError(getApiErrorMessage(err, tr('Impossible de lancer le paiement.')));
      clearRedirecting();
    }
  }, [accountPhone, attemptKey, clearRedirecting, saleId, tr]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoading(true);
      setError(null);
      const alreadyAttempted = sessionStorage.getItem(attemptKey) === '1';
      try {
        if (mode === 'subscription') {
          const planList = await fetchPlans();
          if (cancelled) return;
          const publicPlans = planList.filter((p) => p.is_public !== false);
          setPlans(publicPlans);
          if (planFromUrl) {
            const matched = publicPlans.find((p) => p.code === planFromUrl);
            if (!matched) {
              setError(tr('Pack introuvable.'));
              return;
            }
            if (Number(matched.price) <= 0) {
              await changePlan(matched.code, 'monthly', 1);
              if (!cancelled) {
                setPaid(true);
              }
              return;
            }
            // Ne relance pas auto si l’utilisateur revient de SasPay.
            if (!alreadyAttempted && !autoStarted.current) {
              autoStarted.current = true;
              await openSubscriptionPay(matched.code, months);
            }
          }
        } else if (mode === 'sale' && saleId) {
          const sale = await fetchSale(Number(saleId));
          if (cancelled) return;
          if (sale.payment_status === 'paid') {
            setPaid(true);
            return;
          }
          if (!alreadyAttempted && !autoStarted.current) {
            autoStarted.current = true;
            await openSalePay();
          }
        } else {
          setError(tr('Paramètres de paiement invalides.'));
        }
      } catch (err) {
        if (!cancelled) {
          setError(getApiErrorMessage(err, tr('Impossible de préparer le paiement.')));
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [mode, saleId, planFromUrl, months, attemptKey, openSubscriptionPay, openSalePay, tr]);

  const pickPlan = async (plan: Plan, payMonths = months) => {
    if (Number(plan.price) <= 0) {
      setRedirecting(true);
      try {
        await changePlan(plan.code, 'monthly', 1);
        setPaid(true);
      } catch (err) {
        setError(getApiErrorMessage(err));
      } finally {
        setRedirecting(false);
      }
      return;
    }
    await openSubscriptionPay(plan.code, payMonths >= 12 ? 12 : 1);
  };

  if (loading || redirecting) {
    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', alignItems: 'center', py: 10, gap: 2 }}>
        <CircularProgress />
        <Typography color="text.secondary">
          {redirecting
            ? tr('Ouverture de la page de paiement…')
            : tr('Préparation du paiement…')}
        </Typography>
        <Button
          variant="text"
          onClick={() => {
            clearRedirecting();
            navigate(mode === 'sale' ? '/sales' : '/subscription');
          }}
        >
          {tr('Annuler')}
        </Button>
        {error && (
          <Alert severity="error" sx={{ mt: 2, maxWidth: 480 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        )}
        {error && (
          <Button variant="outlined" onClick={() => navigate('/subscription')}>
            {tr('Retour')}
          </Button>
        )}
      </Box>
    );
  }

  return (
    <Box sx={{ maxWidth: mode === 'subscription' && !planFromUrl ? 1100 : 720, mx: 'auto', pb: 4 }}>
      <PageHeader
        title={mode === 'subscription' ? tr('Choisir un abonnement') : tr('Paiement sécurisé')}
        subtitle={
          mode === 'subscription'
            ? tr('Choisissez votre pack : le paiement s’ouvre ensuite tout de suite.')
            : tr('Paiement sécurisé')
        }
      />

      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}

      {paid ? (
        <Box
          sx={{
            bgcolor: '#fff',
            borderRadius: 3,
            border: '1px solid #E2E8F0',
            p: { xs: 3, md: 4 },
            textAlign: 'center',
          }}
        >
          <Alert severity="success" sx={{ mb: 2, textAlign: 'left' }}>
            {tr('Paiement confirmé avec succès.')}
          </Alert>
          <Button
            variant="contained"
            size="large"
            onClick={() => navigate(mode === 'sale' ? '/sales' : '/subscription')}
          >
            {mode === 'sale' ? tr('Voir les ventes') : tr("Retour à l'abonnement")}
          </Button>
        </Box>
      ) : mode === 'subscription' && !planFromUrl ? (
        <Box>
          <Typography
            sx={{
              textAlign: 'center',
              color: 'text.secondary',
              mb: 3,
              maxWidth: 520,
              mx: 'auto',
            }}
          >
            {tr('Choisissez le pack adapté à votre commerce. La page de paiement s’ouvre immédiatement.')}
          </Typography>
          <PlanPricingCards
            plans={plans}
            recommendedCode="business"
            loading={redirecting}
            tr={tr}
            onSelect={(plan, payMonths) => { void pickPlan(plan, payMonths); }}
            ctaLabel={(_plan, { free }) => (free ? tr('Activer') : tr("S'abonner"))}
          />
        </Box>
      ) : (
        <Box sx={{ textAlign: 'center', py: 4 }}>
          <Button variant="contained" onClick={() => {
            if (mode === 'sale') void openSalePay();
            else if (planFromUrl) void openSubscriptionPay(planFromUrl, months);
          }}
          >
            {tr('Réessayer le paiement')}
          </Button>
          <Button sx={{ ml: 1 }} onClick={() => navigate('/subscription')}>
            {tr('Retour')}
          </Button>
        </Box>
      )}
    </Box>
  );
}
