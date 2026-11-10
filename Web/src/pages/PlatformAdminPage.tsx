import { useEffect, useState } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import Grid from '@mui/material/Grid2';
import RefreshIcon from '@mui/icons-material/Refresh';
import BusinessIcon from '@mui/icons-material/Business';
import PeopleIcon from '@mui/icons-material/People';
import VisibilityIcon from '@mui/icons-material/Visibility';
import LoginIcon from '@mui/icons-material/Login';
import StorefrontIcon from '@mui/icons-material/Storefront';
import WorkspacePremiumIcon from '@mui/icons-material/WorkspacePremium';
import PaymentsIcon from '@mui/icons-material/Payments';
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
import PageHeader from '../components/PageHeader';
import StatCard from '../components/StatCard';
import { fetchPlatformOverview, type PlatformOverview } from '../api/platform';
import { getApiErrorMessage } from '../api/client';
import { formatCurrency, formatNumber } from '../utils/format';
import { useLocale } from '../locale/useLocale';
import { Navigate } from 'react-router-dom';
import { useAppSelector } from '../store/hooks';

function mergeSeries(data: PlatformOverview) {
  const map = new Map<string, Record<string, string | number>>();
  for (const p of data.series.page_views) {
    map.set(p.date, { date: p.date.slice(5), views: p.count, logins: 0, regs: 0, shop: 0 });
  }
  for (const p of data.series.logins) {
    const row = map.get(p.date) || { date: p.date.slice(5), views: 0, logins: 0, regs: 0, shop: 0 };
    row.logins = p.count;
    map.set(p.date, row);
  }
  for (const p of data.series.registrations) {
    const row = map.get(p.date) || { date: p.date.slice(5), views: 0, logins: 0, regs: 0, shop: 0 };
    row.regs = p.count;
    map.set(p.date, row);
  }
  for (const p of data.series.shop_views) {
    const row = map.get(p.date) || { date: p.date.slice(5), views: 0, logins: 0, regs: 0, shop: 0 };
    row.shop = p.count;
    map.set(p.date, row);
  }
  return Array.from(map.values());
}

export default function PlatformAdminPage() {
  const { tr } = useLocale();
  const user = useAppSelector((s) => s.auth.user);
  const [data, setData] = useState<PlatformOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await fetchPlatformOverview());
    } catch (err) {
      setError(getApiErrorMessage(err, tr('Impossible de charger les statistiques plateforme.')));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.is_superuser) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.is_superuser]);

  if (!user?.is_superuser) {
    return <Navigate to="/" replace />;
  }

  const chart = data ? mergeSeries(data) : [];

  return (
    <Box>
      <PageHeader
        title={tr('Admin plateforme')}
        subtitle={tr('Trafic, connexions, abonnements et inscriptions Stokeya')}
        action={(
          <Button startIcon={<RefreshIcon />} variant="outlined" onClick={load} disabled={loading}>
            {tr('Actualiser')}
          </Button>
        )}
      />

      {loading && !data && (
        <Box sx={{ display: 'flex', justifyContent: 'center', py: 8 }}>
          <CircularProgress />
        </Box>
      )}

      {error && (
        <Typography color="error" sx={{ mb: 2 }}>{error}</Typography>
      )}

      {data && (
        <Stack spacing={3}>
          <Grid container spacing={2}>
            <Grid size={{ xs: 6, md: 3 }}>
              <StatCard
                label={tr('Entreprises')}
                value={data.companies.total}
                subtitle={`${data.companies.new_week} ${tr('cette semaine')}`}
                icon={<BusinessIcon />}
                color="#0D9488"
                index={0}
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <StatCard
                label={tr('Utilisateurs')}
                value={data.users.total}
                subtitle={`${data.users.logins_today} ${tr('connexions aujourd’hui')}`}
                icon={<PeopleIcon />}
                color="#2563EB"
                index={1}
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <StatCard
                label={tr('Visites pages')}
                value={data.traffic.page_views_today}
                subtitle={`${data.traffic.page_views_week} / ${tr('7 jours')}`}
                icon={<VisibilityIcon />}
                color="#7C3AED"
                index={2}
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <StatCard
                label={tr('Boutique publique')}
                value={data.traffic.shop_views_today}
                subtitle={`${data.traffic.shop_views_week} / ${tr('7 jours')}`}
                icon={<StorefrontIcon />}
                color="#EA580C"
                index={3}
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <StatCard
                label={tr('Connexions (7j)')}
                value={data.users.logins_week}
                icon={<LoginIcon />}
                color="#0891B2"
                index={4}
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <StatCard
                label={tr('Abonnements actifs')}
                value={data.subscriptions.by_status.active}
                subtitle={`${data.subscriptions.by_status.trial} ${tr('essais')}`}
                icon={<WorkspacePremiumIcon />}
                color="#CA8A04"
                index={5}
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <StatCard
                label={tr('Expire bientôt')}
                value={data.subscriptions.expiring_soon}
                subtitle={`${data.subscriptions.expired} ${tr('expirés')}`}
                icon={<WorkspacePremiumIcon />}
                color="#DC2626"
                index={6}
              />
            </Grid>
            <Grid size={{ xs: 6, md: 3 }}>
              <StatCard
                label={tr('Revenus abonnements (mois)')}
                value={formatCurrency(data.payments.revenue_month)}
                subtitle={`${data.payments.completed_week} ${tr('paiements / 7j')}`}
                icon={<PaymentsIcon />}
                color="#16A34A"
                index={7}
              />
            </Grid>
          </Grid>

          <Card>
            <CardContent>
              <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 2 }}>
                {tr('Trafic 30 jours')}
              </Typography>
              <Box sx={{ width: '100%', height: 320 }}>
                <ResponsiveContainer>
                  <LineChart data={chart}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="views" name={tr('Pages')} stroke="#7C3AED" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="shop" name={tr('Boutique')} stroke="#EA580C" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="logins" name={tr('Connexions')} stroke="#0891B2" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="regs" name={tr('Inscriptions')} stroke="#0D9488" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </Box>
            </CardContent>
          </Card>

          <Grid container spacing={2}>
            <Grid size={{ xs: 12, md: 6 }}>
              <Card sx={{ height: '100%' }}>
                <CardContent>
                  <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 1.5 }}>
                    {tr('Abonnements par pack')}
                  </Typography>
                  <Stack spacing={1}>
                    {data.subscriptions.by_plan.map((p) => (
                      <Box key={p.plan} sx={{ display: 'flex', justifyContent: 'space-between' }}>
                        <Typography variant="body2">{p.plan}</Typography>
                        <Chip size="small" label={formatNumber(p.count)} />
                      </Box>
                    ))}
                    {!data.subscriptions.by_plan.length && (
                      <Typography variant="body2" color="text.secondary">{tr('Aucune donnée')}</Typography>
                    )}
                  </Stack>
                  <Stack direction="row" spacing={1} sx={{ mt: 2, flexWrap: 'wrap', gap: 1 }}>
                    <Chip label={`${tr('Actifs')}: ${data.subscriptions.by_status.active}`} color="success" size="small" />
                    <Chip label={`${tr('Essai')}: ${data.subscriptions.by_status.trial}`} color="info" size="small" />
                    <Chip label={`${tr('Suspendus')}: ${data.subscriptions.by_status.suspended}`} size="small" />
                    <Chip label={`${tr('Annulés')}: ${data.subscriptions.by_status.cancelled}`} size="small" />
                  </Stack>
                </CardContent>
              </Card>
            </Grid>
            <Grid size={{ xs: 12, md: 6 }}>
              <Card sx={{ height: '100%' }}>
                <CardContent>
                  <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 1.5 }}>
                    {tr('Pages les plus vues (7j)')}
                  </Typography>
                  <Stack spacing={1}>
                    {data.top_paths.map((p) => (
                      <Box key={p.path} sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
                        <Typography variant="body2" sx={{ wordBreak: 'break-all' }}>{p.path}</Typography>
                        <Typography variant="body2" fontWeight={700}>{formatNumber(p.count)}</Typography>
                      </Box>
                    ))}
                    {!data.top_paths.length && (
                      <Typography variant="body2" color="text.secondary">
                        {tr('Les visites apparaîtront ici dès la navigation.')}
                      </Typography>
                    )}
                  </Stack>
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 2 }}>
                    {tr('Sessions uniques (7j)')}: {formatNumber(data.traffic.unique_sessions_week)}
                    {' · '}
                    {tr('Revenu total')}: {formatCurrency(data.payments.revenue_total)}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          <Grid container spacing={2}>
            <Grid size={{ xs: 12, md: 7 }}>
              <Card>
                <CardContent>
                  <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 1.5 }}>
                    {tr('Dernières entreprises')}
                  </Typography>
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>{tr('Entreprise')}</TableCell>
                        <TableCell>{tr('Pack')}</TableCell>
                        <TableCell>{tr('Statut')}</TableCell>
                        <TableCell>{tr('Fin')}</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {data.recent_companies.map((c) => (
                        <TableRow key={c.id}>
                          <TableCell>
                            <Typography variant="body2" fontWeight={600}>{c.name}</Typography>
                            <Typography variant="caption" color="text.secondary">{c.email}</Typography>
                          </TableCell>
                          <TableCell>{c.plan || '—'}</TableCell>
                          <TableCell>{c.subscription_status || '—'}</TableCell>
                          <TableCell>{c.end_date || '—'}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </CardContent>
              </Card>
            </Grid>
            <Grid size={{ xs: 12, md: 5 }}>
              <Card>
                <CardContent>
                  <Typography variant="subtitle1" fontWeight={700} sx={{ mb: 1.5 }}>
                    {tr('Dernières connexions')}
                  </Typography>
                  <Stack spacing={1.25}>
                    {data.recent_logins.map((l, i) => (
                      <Box key={`${l.at}-${i}`}>
                        <Typography variant="body2" fontWeight={600}>{l.email || '—'}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {l.company || '—'} · {new Date(l.at).toLocaleString()}
                        </Typography>
                      </Box>
                    ))}
                    {!data.recent_logins.length && (
                      <Typography variant="body2" color="text.secondary">
                        {tr('Aucune connexion trackée pour l’instant.')}
                      </Typography>
                    )}
                  </Stack>
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        </Stack>
      )}
    </Box>
  );
}
