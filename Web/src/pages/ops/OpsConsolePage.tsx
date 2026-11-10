import { useCallback, useEffect, useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  Paper,
  Stack,
  Tab,
  Tabs,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import Grid from '@mui/material/Grid2';
import LogoutIcon from '@mui/icons-material/Logout';
import RefreshIcon from '@mui/icons-material/Refresh';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { getApiErrorMessage } from '../../api/client';
import {
  fetchOpsCompanies,
  fetchOpsOverview,
  fetchOpsUsers,
  getOpsAccessToken,
  opsCompanyAction,
  opsLogout,
  opsUserAction,
  type OpsCompany,
  type OpsUser,
} from '../../api/ops';
import type { PlatformOverview } from '../../api/platform';
import { formatCurrency, formatNumber } from '../../utils/format';

function mergeSeries(data: PlatformOverview) {
  const map = new Map<string, Record<string, string | number>>();
  for (const p of data.series.page_views) {
    map.set(p.date, { date: p.date.slice(5), views: p.count, logins: 0, regs: 0, shop: 0 });
  }
  const bump = (key: 'logins' | 'regs' | 'shop', series: { date: string; count: number }[]) => {
    for (const p of series) {
      const row = map.get(p.date) || { date: p.date.slice(5), views: 0, logins: 0, regs: 0, shop: 0 };
      row[key] = p.count;
      map.set(p.date, row);
    }
  };
  bump('logins', data.series.logins);
  bump('regs', data.series.registrations);
  bump('shop', data.series.shop_views);
  return Array.from(map.values());
}

function Stat({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <Paper sx={{ p: 2, height: '100%' }}>
      <Typography variant="caption" color="text.secondary" sx={{ textTransform: 'uppercase' }}>
        {label}
      </Typography>
      <Typography variant="h5" fontWeight={800}>{value}</Typography>
      {sub && <Typography variant="caption" color="text.secondary">{sub}</Typography>}
    </Paper>
  );
}

export default function OpsConsolePage() {
  const navigate = useNavigate();
  const hasToken = Boolean(getOpsAccessToken());
  const [tab, setTab] = useState(0);
  const [overview, setOverview] = useState<PlatformOverview | null>(null);
  const [users, setUsers] = useState<OpsUser[]>([]);
  const [companies, setCompanies] = useState<OpsCompany[]>([]);
  const [qUsers, setQUsers] = useState('');
  const [qCompanies, setQCompanies] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!getOpsAccessToken()) return;
    setLoading(true);
    setError(null);
    try {
      const ov = await fetchOpsOverview();
      setOverview(ov);
      const [us, cos] = await Promise.all([
        fetchOpsUsers(qUsers),
        fetchOpsCompanies(qCompanies),
      ]);
      setUsers(us);
      setCompanies(cos);
    } catch (err) {
      setError(getApiErrorMessage(err, 'Impossible de charger la console.'));
    } finally {
      setLoading(false);
    }
  }, [qUsers, qCompanies]);

  useEffect(() => {
    if (hasToken) load();
  }, [hasToken, load]);

  if (!hasToken) {
    return <Navigate to="/ops/login" replace />;
  }

  const logout = () => {
    void opsLogout().finally(() => {
      navigate('/ops/login', { replace: true });
    });
  };

  const runUser = async (id: number, action: string, extra?: Record<string, unknown>) => {
    setMsg(null);
    try {
      const updated = await opsUserAction(id, action, extra);
      setUsers((prev) => prev.map((u) => (u.id === id ? updated : u)));
      setMsg(`Utilisateur #${id} — ${action} OK`);
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const runCompany = async (id: number, action: string, extra?: Record<string, unknown>) => {
    setMsg(null);
    try {
      const updated = await opsCompanyAction(id, action, extra);
      setCompanies((prev) => prev.map((c) => (c.id === id ? updated : c)));
      setMsg(`Entreprise #${id} — ${action} OK`);
      if (action === 'deactivate') {
        const us = await fetchOpsUsers(qUsers);
        setUsers(us);
      }
    } catch (err) {
      setError(getApiErrorMessage(err));
    }
  };

  const chart = overview ? mergeSeries(overview) : [];

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: '#F1F5F9' }}>
      <Box
        sx={{
          bgcolor: '#0B1F3A',
          color: '#fff',
          px: { xs: 2, md: 3 },
          py: 2,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 2,
          flexWrap: 'wrap',
        }}
      >
        <Box>
          <Typography variant="overline" sx={{ opacity: 0.7 }}>Stokeya · privé</Typography>
          <Typography variant="h5" fontWeight={800}>Console Ops</Typography>
        </Box>
        <Stack direction="row" spacing={1}>
          <Button startIcon={<RefreshIcon />} variant="outlined" color="inherit" onClick={load}>
            {loading ? 'Chargement…' : 'Actualiser'}
          </Button>
          <Button startIcon={<LogoutIcon />} variant="contained" color="error" onClick={logout}>
            Quitter
          </Button>
        </Stack>
      </Box>

      <Box sx={{ p: { xs: 2, md: 3 }, maxWidth: 1400, mx: 'auto' }}>
        {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}
        {msg && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setMsg(null)}>{msg}</Alert>}

        {loading && !overview ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 10 }}><CircularProgress /></Box>
        ) : overview && (
          <>
            <Grid container spacing={2} sx={{ mb: 2 }}>
              <Grid size={{ xs: 6, md: 3 }}>
                <Stat label="Entreprises" value={overview.companies.total} sub={`+${overview.companies.new_week} / 7j`} />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <Stat label="Utilisateurs" value={overview.users.total} sub={`${overview.users.logins_today} connexions aujourd’hui`} />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <Stat label="Visites pages" value={overview.traffic.page_views_today} sub={`${overview.traffic.page_views_week} / 7j`} />
              </Grid>
              <Grid size={{ xs: 6, md: 3 }}>
                <Stat
                  label="Revenus abonn. (mois)"
                  value={formatCurrency(overview.payments.revenue_month)}
                  sub={`${overview.subscriptions.by_status.active} actifs · ${overview.subscriptions.expiring_soon} bientôt`}
                />
              </Grid>
            </Grid>

            <Paper sx={{ mb: 2 }}>
              <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable">
                <Tab label="Trafic" />
                <Tab label={`Utilisateurs (${users.length})`} />
                <Tab label={`Entreprises (${companies.length})`} />
              </Tabs>
              <Divider />

              {tab === 0 && (
                <Box sx={{ p: 2, height: 360 }}>
                  <ResponsiveContainer>
                    <LineChart data={chart}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                      <Tooltip />
                      <Legend />
                      <Line type="monotone" dataKey="views" name="Pages" stroke="#7C3AED" strokeWidth={2} dot={false} />
                      <Line type="monotone" dataKey="shop" name="Boutique" stroke="#EA580C" strokeWidth={2} dot={false} />
                      <Line type="monotone" dataKey="logins" name="Connexions" stroke="#0891B2" strokeWidth={2} dot={false} />
                      <Line type="monotone" dataKey="regs" name="Inscriptions" stroke="#0D9488" strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                </Box>
              )}

              {tab === 1 && (
                <Box sx={{ p: 2 }}>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mb: 2 }}>
                    <TextField
                      size="small"
                      label="Rechercher utilisateur / entreprise"
                      value={qUsers}
                      onChange={(e) => setQUsers(e.target.value)}
                      fullWidth
                    />
                    <Button variant="outlined" onClick={load}>Filtrer</Button>
                  </Stack>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Utilisateur</TableCell>
                        <TableCell>Entreprise</TableCell>
                        <TableCell>Statut</TableCell>
                        <TableCell align="right">Actions</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {users.map((u) => (
                        <TableRow key={u.id}>
                          <TableCell>
                            <Typography variant="body2" fontWeight={700}>{u.full_name}</Typography>
                            <Typography variant="caption" color="text.secondary">{u.email}</Typography>
                            {u.is_superuser && <Chip size="small" label="OPS" sx={{ ml: 1 }} color="warning" />}
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2">{u.company_name || '—'}</Typography>
                            <Typography variant="caption" color="text.secondary">
                              {u.plan || '—'} · {u.subscription_status || '—'}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Chip
                              size="small"
                              label={u.is_active ? 'Actif' : 'Désactivé'}
                              color={u.is_active ? 'success' : 'default'}
                            />
                          </TableCell>
                          <TableCell align="right">
                            <Stack direction="row" spacing={0.5} justifyContent="flex-end" flexWrap="wrap" useFlexGap>
                              {u.is_active ? (
                                <Button size="small" color="warning" disabled={u.is_superuser} onClick={() => runUser(u.id, 'deactivate')}>
                                  Bloquer
                                </Button>
                              ) : (
                                <Button size="small" color="success" onClick={() => runUser(u.id, 'activate')}>
                                  Activer
                                </Button>
                              )}
                              <Button
                                size="small"
                                disabled={u.is_superuser}
                                onClick={() => {
                                  const pwd = window.prompt('Nouveau mot de passe (min. 8) :');
                                  if (pwd) runUser(u.id, 'reset_password', { password: pwd });
                                }}
                              >
                                Reset MDP
                              </Button>
                            </Stack>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Box>
              )}

              {tab === 2 && (
                <Box sx={{ p: 2 }}>
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} sx={{ mb: 2 }}>
                    <TextField
                      size="small"
                      label="Rechercher entreprise"
                      value={qCompanies}
                      onChange={(e) => setQCompanies(e.target.value)}
                      fullWidth
                    />
                    <Button variant="outlined" onClick={load}>Filtrer</Button>
                  </Stack>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Entreprise</TableCell>
                        <TableCell>Abonnement</TableCell>
                        <TableCell>Users</TableCell>
                        <TableCell align="right">Actions</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {companies.map((c) => (
                        <TableRow key={c.id}>
                          <TableCell>
                            <Typography variant="body2" fontWeight={700}>{c.name}</Typography>
                            <Typography variant="caption" color="text.secondary">{c.email}</Typography>
                            {!c.is_active && <Chip size="small" label="OFF" sx={{ ml: 1 }} />}
                          </TableCell>
                          <TableCell>
                            <Typography variant="body2">{c.plan || '—'}</Typography>
                            <Typography variant="caption" color="text.secondary">
                              {c.subscription_status || '—'} · fin {c.end_date || '—'}
                            </Typography>
                          </TableCell>
                          <TableCell>{formatNumber(c.users_count)}</TableCell>
                          <TableCell align="right">
                            <Stack direction="row" spacing={0.5} justifyContent="flex-end" flexWrap="wrap" useFlexGap>
                              {c.is_active ? (
                                <Button size="small" color="warning" onClick={() => runCompany(c.id, 'deactivate')}>
                                  Couper accès
                                </Button>
                              ) : (
                                <Button size="small" color="success" onClick={() => runCompany(c.id, 'activate')}>
                                  Réactiver
                                </Button>
                              )}
                              <Button size="small" onClick={() => runCompany(c.id, 'suspend_subscription')}>
                                Suspendre abo
                              </Button>
                              <Button size="small" color="success" onClick={() => runCompany(c.id, 'activate_subscription')}>
                                Activer abo
                              </Button>
                              <Button size="small" onClick={() => runCompany(c.id, 'extend_days', { days: 30 })}>
                                +30j
                              </Button>
                              <Button
                                size="small"
                                onClick={() => {
                                  const code = window.prompt('Code pack (starter / business / enterprise) :', c.plan_code || 'business');
                                  if (!code) return;
                                  const months = window.prompt('Durée (1 ou 12) :', '1');
                                  runCompany(c.id, 'set_plan', { plan_code: code, months: Number(months) || 1 });
                                }}
                              >
                                Changer pack
                              </Button>
                            </Stack>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </Box>
              )}
            </Paper>
          </>
        )}
      </Box>
    </Box>
  );
}
