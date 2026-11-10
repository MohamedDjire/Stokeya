import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
} from '@mui/material';
import ErrorOutlineIcon from '@mui/icons-material/ErrorOutline';
import type { Subscription } from '../api/subscription';
import { useLocale } from '../locale/useLocale';
import {
  SUBSCRIPTION_EXPIRED_MESSAGE,
  assertWritable,
  notifySubscriptionExpired,
  onSubscriptionExpired,
  setWriteLocked,
} from './lock';

interface SubscriptionAccessValue {
  subscription: Subscription | null;
  locked: boolean;
  guard: () => boolean;
}

const SubscriptionAccessContext = createContext<SubscriptionAccessValue>({
  subscription: null,
  locked: false,
  guard: () => true,
});

export function useSubscriptionAccess() {
  return useContext(SubscriptionAccessContext);
}

export function SubscriptionAccessProvider({
  subscription,
  children,
}: {
  subscription: Subscription | null;
  children: ReactNode;
}) {
  const { tr } = useLocale();
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const locked = Boolean(subscription && !subscription.is_valid);

  useEffect(() => {
    setWriteLocked(locked);
  }, [locked]);

  const show = useCallback(() => setOpen(true), []);

  useEffect(() => onSubscriptionExpired(show), [show]);

  useEffect(() => {
    if (!locked) return undefined;
    const onClick = (event: MouseEvent) => {
      if (location.pathname === '/subscription' || location.pathname.startsWith('/payment')) return;
      const target = event.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-subscription-ok], [data-expired-dialog], .MuiDrawer-root, .MuiAppBar-root, footer')) {
        return;
      }
      const writeControl = target.closest(
        '.MuiButton-contained, .MuiFab-root, .MuiIconButton-root, [role="menuitem"], .MuiDataGrid-row',
      );
      if (!writeControl) return;
      event.preventDefault();
      event.stopPropagation();
      notifySubscriptionExpired();
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [locked, location.pathname]);

  const value = useMemo<SubscriptionAccessValue>(
    () => ({
      subscription,
      locked,
      guard: assertWritable,
    }),
    [subscription, locked],
  );

  return (
    <SubscriptionAccessContext.Provider value={value}>
      {children}
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        data-expired-dialog
        maxWidth="sm"
        fullWidth
        PaperProps={{
          sx: {
            overflow: 'hidden',
            border: '2px solid #C62828',
            boxShadow: '0 18px 40px rgba(198,40,40,0.22)',
          },
        }}
      >
        <DialogTitle
          sx={{
            bgcolor: '#C62828',
            color: '#fff',
            fontWeight: 800,
            fontSize: '1.35rem',
            letterSpacing: '-0.02em',
            py: 1.75,
          }}
        >
          <Stack direction="row" alignItems="center" spacing={1.25}>
            <ErrorOutlineIcon sx={{ fontSize: 32 }} />
            <span>{tr('Abonnement expiré')}</span>
          </Stack>
        </DialogTitle>
        <DialogContent sx={{ pt: 2.5, pb: 1 }}>
          <Alert
            severity="error"
            icon={false}
            sx={{
              mt: 1.5,
              fontWeight: 600,
              fontSize: '0.98rem',
              lineHeight: 1.5,
              color: '#7F1D1D',
              bgcolor: '#FEF2F2',
              border: '1px solid #FECACA',
            }}
          >
            {tr(SUBSCRIPTION_EXPIRED_MESSAGE)}
          </Alert>
        </DialogContent>
        <DialogActions data-subscription-ok sx={{ px: 3, pb: 2.5, pt: 1 }}>
          <Button onClick={() => setOpen(false)}>{tr('Fermer')}</Button>
          <Button
            variant="contained"
            color="error"
            sx={{
              bgcolor: '#C62828',
              fontWeight: 800,
              px: 2.5,
              '&:hover': { bgcolor: '#B71C1C' },
            }}
            onClick={() => {
              setOpen(false);
              navigate('/subscription');
            }}
          >
            {tr('Renouveler maintenant')}
          </Button>
        </DialogActions>
      </Dialog>
    </SubscriptionAccessContext.Provider>
  );
}

export { assertWritable };
