import { FormEvent, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { getApiErrorMessage } from '../../api/client';
import { getOpsAccessToken, opsLogin } from '../../api/ops';

export default function OpsLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (getOpsAccessToken()) {
    return <Navigate to="/ops" replace />;
  }

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await opsLogin(email.trim(), password);
      navigate('/ops', { replace: true });
    } catch (err) {
      setError(getApiErrorMessage(err, 'Accès refusé.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box
      sx={{
        minHeight: '100vh',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        px: 2,
        background: 'linear-gradient(160deg, #0B1F3A 0%, #0F766E 55%, #134E4A 100%)',
      }}
    >
      <Paper sx={{ width: '100%', maxWidth: 420, p: 3.5, borderRadius: 3 }}>
        <Typography variant="overline" color="text.secondary">Stokeya</Typography>
        <Typography variant="h5" fontWeight={800} sx={{ mb: 0.5 }}>
          Console Ops
        </Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
          Accès réservé — hors application commerçant
        </Typography>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Stack component="form" spacing={2} onSubmit={onSubmit}>
          <TextField
            label="Email ops"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="username"
            fullWidth
          />
          <TextField
            label="Mot de passe"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            autoComplete="current-password"
            fullWidth
          />
          <Button type="submit" variant="contained" size="large" disabled={busy}>
            {busy ? 'Connexion…' : 'Entrer'}
          </Button>
        </Stack>
      </Paper>
    </Box>
  );
}
