import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Box, Button, Typography } from '@mui/material';
import RefreshIcon from '@mui/icons-material/Refresh';

const RELOAD_FLAG = 'stokeya.chunkReloadAt';

/** Fichier JS d'une ancienne version introuvable (le site vient d'être mis à jour). */
function isChunkError(error: unknown) {
  const msg = error instanceof Error ? `${error.name} ${error.message}` : String(error);
  return /dynamically imported module|Importing a module script failed|ChunkLoadError|Loading chunk|error loading dynamically/i.test(msg);
}

interface State {
  error: unknown;
}

/**
 * Filet de sécurité : au lieu d'un écran blanc, on propose de recharger.
 * Après une mise à jour du site, un ancien fichier peut manquer : on recharge
 * alors automatiquement une fois (le panier de la boutique est gardé dans le navigateur).
 */
export default class AppErrorBoundary extends Component<{ children: ReactNode }, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: unknown): State {
    return { error };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error('[Stokeya] Erreur d’affichage', error, info.componentStack);
    if (isChunkError(error)) {
      let last = 0;
      try { last = Number(window.sessionStorage.getItem(RELOAD_FLAG) || 0); } catch { /* ignore */ }
      if (Date.now() - last > 60_000) {
        try { window.sessionStorage.setItem(RELOAD_FLAG, String(Date.now())); } catch { /* ignore */ }
        window.location.reload();
      }
    }
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <Box sx={{ minHeight: '100vh', display: 'grid', placeItems: 'center', p: 3, bgcolor: '#F5F7F9' }}>
        <Box sx={{ maxWidth: 420, textAlign: 'center', bgcolor: '#fff', borderRadius: '18px', px: 4, py: 5, boxShadow: '0 12px 40px rgba(15,27,36,.08)' }}>
          <Typography variant="h6" fontWeight={800} sx={{ mb: 1 }}>
            Un petit souci d’affichage
          </Typography>
          <Typography color="text.secondary" sx={{ mb: 3, fontSize: '0.92rem' }}>
            La page n’a pas pu s’afficher correctement. Rechargez-la : votre panier est conservé.
          </Typography>
          <Button
            variant="contained"
            disableElevation
            startIcon={<RefreshIcon />}
            onClick={() => window.location.reload()}
            sx={{ borderRadius: 999, textTransform: 'none', fontWeight: 800, px: 3 }}
          >
            Recharger la page
          </Button>
        </Box>
      </Box>
    );
  }
}
