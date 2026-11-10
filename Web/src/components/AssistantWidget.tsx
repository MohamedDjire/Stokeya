import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Avatar,
  Box,
  ButtonBase,
  Fab,
  IconButton,
  InputBase,
  Paper,
  Stack,
  Tooltip,
  Typography,
  useMediaQuery,
  useTheme,
} from '@mui/material';
import { keyframes } from '@mui/system';
import SmartToyOutlinedIcon from '@mui/icons-material/SmartToyOutlined';
import CloseIcon from '@mui/icons-material/Close';
import SendRoundedIcon from '@mui/icons-material/SendRounded';
import RestartAltIcon from '@mui/icons-material/RestartAlt';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import WhatsAppIcon from '@mui/icons-material/WhatsApp';
import EmailOutlinedIcon from '@mui/icons-material/EmailOutlined';
import ThumbUpOutlinedIcon from '@mui/icons-material/ThumbUpOutlined';
import ThumbDownOutlinedIcon from '@mui/icons-material/ThumbDownOutlined';
import {
  answer,
  byId,
  suggestionsFor,
  SUPPORT,
  type AssistantAction,
  type KnowledgeEntry,
} from '../assistant/knowledge';
import type { Subscription } from '../api/subscription';
import { formatDate } from '../utils/format';

export const OPEN_ASSISTANT_EVENT = 'stokeya:open-assistant';
export const openAssistant = () => window.dispatchEvent(new Event(OPEN_ASSISTANT_EVENT));

type Msg =
  | { id: string; from: 'user'; text: string }
  | {
      id: string;
      from: 'bot';
      text: string;
      actions?: AssistantAction[];
      chips?: { id: string; label: string }[];
      feedback?: boolean;
      voted?: 'up' | 'down';
    };

const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)';
const popIn = keyframes`from { opacity: 0; transform: translateY(16px) scale(0.96); } to { opacity: 1; transform: none; }`;
const msgIn = keyframes`from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; }`;
const dot = keyframes`0%, 80%, 100% { transform: translateY(0); opacity: .35; } 40% { transform: translateY(-4px); opacity: 1; }`;
const ring = keyframes`0% { box-shadow: 0 0 0 0 rgba(13,148,136,.45); } 70% { box-shadow: 0 0 0 14px rgba(13,148,136,0); } 100% { box-shadow: 0 0 0 0 rgba(13,148,136,0); }`;

const uid = () => Math.random().toString(36).slice(2, 10);
const STORE_KEY = 'stokeya_assistant_v1';

function load(): Msg[] {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    const arr = raw ? (JSON.parse(raw) as Msg[]) : [];
    return Array.isArray(arr) ? arr.slice(-60) : [];
  } catch {
    return [];
  }
}
function save(msgs: Msg[]) {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(msgs.slice(-60)));
  } catch {
    /* stockage indisponible : la conversation reste en mémoire */
  }
}

/** Mise en forme légère : **gras**, listes numérotées et puces. */
function RichText({ text }: { text: string }) {
  const inline = (line: string): ReactNode[] =>
    line.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
      part.startsWith('**') && part.endsWith('**') ? (
        <Box key={i} component="strong" sx={{ fontWeight: 700 }}>{part.slice(2, -2)}</Box>
      ) : (
        <Fragment key={i}>{part}</Fragment>
      ),
    );
  return (
    <Stack spacing={0.6}>
      {text.split('\n').filter(Boolean).map((line, i) => {
        const num = line.match(/^(\d+)\.\s+(.*)$/);
        const bullet = line.match(/^[•-]\s+(.*)$/);
        if (num || bullet) {
          return (
            <Stack key={i} direction="row" spacing={1} alignItems="flex-start">
              <Box
                sx={{
                  flexShrink: 0, mt: '1px', minWidth: 20, height: 20, borderRadius: '10px',
                  display: 'grid', placeItems: 'center', fontSize: 11, fontWeight: 700,
                  bgcolor: num ? 'primary.main' : 'transparent', color: num ? '#fff' : 'primary.main',
                }}
              >
                {num ? num[1] : '•'}
              </Box>
              <Typography variant="body2" sx={{ lineHeight: 1.55 }}>{inline(num ? num[2] : bullet![1])}</Typography>
            </Stack>
          );
        }
        return <Typography key={i} variant="body2" sx={{ lineHeight: 1.55 }}>{inline(line)}</Typography>;
      })}
    </Stack>
  );
}

interface Props {
  firstName?: string;
  subscription?: Subscription | null;
  /** Masque la bulle flottante (ex. sur la caisse) ; l'ouverture reste possible via openAssistant(). */
  hideFab?: boolean;
}

export default function AssistantWidget({ firstName, subscription, hideFab }: Props) {
  const theme = useTheme();
  const phone = useMediaQuery(theme.breakpoints.down('sm'));
  const navigate = useNavigate();
  const location = useLocation();
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>(load);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [seen, setSeen] = useState(() => {
    try { return localStorage.getItem(`${STORE_KEY}_seen`) === '1'; } catch { return true; }
  });
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const timer = useRef<number>();

  useEffect(() => save(msgs), [msgs]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener(OPEN_ASSISTANT_EVENT, onOpen);
    return () => window.removeEventListener(OPEN_ASSISTANT_EVENT, onOpen);
  }, []);

  useEffect(() => {
    if (!open) return;
    if (!seen) {
      setSeen(true);
      try { localStorage.setItem(`${STORE_KEY}_seen`, '1'); } catch { /* ignore */ }
    }
    window.setTimeout(() => inputRef.current?.focus(), 250);
  }, [open, seen]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [msgs, typing, open]);

  const contextual = useMemo(() => suggestionsFor(location.pathname), [location.pathname]);

  /** Phrase dynamique sur l'abonnement réel de l'utilisateur. */
  const subscriptionLine = useCallback((): string => {
    if (!subscription) return '';
    const name = (subscription.plan_name || subscription.plan?.name || '').replace(/^pack\s+/i, '');
    if (!subscription.is_valid) return `\nVotre situation : **${name}**, abonnement **expiré**. Renouvelez pour retrouver l’accès complet.`;
    const days = subscription.days_remaining;
    const end = subscription.end_date ? ` (jusqu’au ${formatDate(subscription.end_date)})` : '';
    const p = subscription.usage?.products;
    const usage = p && !p.unlimited ? ` Produits utilisés : ${p.used} / ${p.limit}.` : '';
    return `\nVotre situation : pack **${name}**${days != null ? `, encore **${days} jour${days > 1 ? 's' : ''}**` : ''}${end}.${usage}`;
  }, [subscription]);

  const botFromEntry = useCallback(
    (entry: KnowledgeEntry, alternatives: KnowledgeEntry[] = []): Msg => {
      const live = ['plans', 'renew', 'product-limit'].includes(entry.id) ? subscriptionLine() : '';
      const relatedIds = [...alternatives.map((a) => a.id), ...(entry.related || [])].filter((id) => id !== entry.id);
      const chips = [...new Set(relatedIds)].slice(0, 3).map((id) => byId(id)).filter(Boolean).map((e) => ({ id: e!.id, label: e!.question }));
      return { id: uid(), from: 'bot', text: entry.answer + live, actions: entry.actions, chips, feedback: entry.id !== 'contact' };
    },
    [subscriptionLine],
  );

  const reply = useCallback(
    (userText: string, forced?: KnowledgeEntry) => {
      setMsgs((m) => [...m, { id: uid(), from: 'user', text: userText }]);
      setTyping(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        let bot: Msg;
        if (forced) bot = botFromEntry(forced);
        else {
          const r = answer(userText, location.pathname);
          if (r.kind === 'answer') bot = botFromEntry(r.entry, r.alternatives);
          else if (r.kind === 'smalltalk') {
            bot = { id: uid(), from: 'bot', text: r.text, chips: r.suggestions.map((e) => ({ id: e.id, label: e.question })) };
          } else {
            bot = {
              id: uid(),
              from: 'bot',
              text: 'Je n’ai pas bien compris votre demande. Essayez avec d’autres mots (par exemple « ajouter du stock » ou « vendre à crédit »), choisissez un sujet ci-dessous, ou écrivez directement à l’équipe.',
              chips: r.suggestions.map((e) => ({ id: e.id, label: e.question })),
            };
          }
        }
        setTyping(false);
        setMsgs((m) => [...m, bot]);
      }, 450 + Math.min(600, userText.length * 12));
    },
    [botFromEntry, location.pathname],
  );

  const send = () => {
    const text = input.trim();
    if (!text || typing) return;
    setInput('');
    reply(text);
  };

  const pickChip = (id: string) => {
    const entry = byId(id);
    if (entry && !typing) reply(entry.question, entry);
  };

  const vote = (msgId: string, v: 'up' | 'down') => {
    setMsgs((m) => m.map((x) => (x.id === msgId && x.from === 'bot' ? { ...x, voted: v } : x)));
    if (v === 'down') {
      setTyping(true);
      timer.current = window.setTimeout(() => {
        setTyping(false);
        const c = byId('contact')!;
        setMsgs((m) => [...m, { id: uid(), from: 'bot', text: `Désolé de ne pas avoir pu vous aider. ${c.answer}`, actions: c.actions }]);
      }, 500);
    }
  };

  const runAction = (a: AssistantAction) => {
    if (a.href) {
      window.open(a.href, a.href.startsWith('mailto:') ? '_self' : '_blank', 'noopener');
      return;
    }
    if (a.path) {
      navigate(a.path);
      if (phone) setOpen(false);
    }
  };

  const reset = () => {
    window.clearTimeout(timer.current);
    setTyping(false);
    setMsgs([]);
  };

  const greeting = `Bonjour${firstName ? ` ${firstName}` : ''} 👋\nJe suis l’assistant Stokeya. Je réponds tout de suite à vos questions sur l’application : produits, caisse, stock, boutique en ligne, abonnement…`;

  const panel = (
    <Paper
      elevation={0}
      role="dialog"
      aria-label="Assistant Stokeya"
      sx={{
        position: 'fixed',
        zIndex: (t) => t.zIndex.modal + 1,
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        bgcolor: 'background.paper',
        animation: `${popIn} .32s ${EASE}`,
        transformOrigin: 'bottom right',
        ...(phone
          ? { inset: 0, borderRadius: 0 }
          : {
              right: 24, bottom: 24, width: 390, height: 'min(620px, calc(100vh - 48px))',
              borderRadius: '20px', border: '1px solid', borderColor: 'divider',
              boxShadow: '0 24px 60px rgba(15,27,36,.18), 0 4px 14px rgba(15,27,36,.08)',
            }),
      }}
    >
      {/* En-tête */}
      <Stack
        direction="row"
        alignItems="center"
        spacing={1.5}
        sx={{
          px: 2, py: 1.5, pt: phone ? 'calc(12px + env(safe-area-inset-top))' : 1.5,
          color: '#fff',
          background: `linear-gradient(135deg, ${theme.palette.primary.dark} 0%, ${theme.palette.primary.main} 100%)`,
        }}
      >
        <Box sx={{ position: 'relative' }}>
          <Avatar sx={{ width: 38, height: 38, bgcolor: 'rgba(255,255,255,.18)' }}>
            <SmartToyOutlinedIcon fontSize="small" />
          </Avatar>
          <Box sx={{ position: 'absolute', right: 0, bottom: 0, width: 10, height: 10, borderRadius: '5px', bgcolor: '#4ADE80', border: '2px solid', borderColor: 'primary.main' }} />
        </Box>
        <Box sx={{ flex: 1, minWidth: 0 }}>
          <Typography sx={{ fontWeight: 700, fontSize: 15, lineHeight: 1.2 }}>Assistant Stokeya</Typography>
          <Typography sx={{ fontSize: 12, opacity: 0.85 }}>Répond instantanément · 24h/24</Typography>
        </Box>
        <Tooltip title="Nouvelle conversation">
          <IconButton size="small" onClick={reset} sx={{ color: '#fff' }} aria-label="Nouvelle conversation">
            <RestartAltIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <IconButton size="small" onClick={() => setOpen(false)} sx={{ color: '#fff' }} aria-label="Fermer">
          <CloseIcon fontSize="small" />
        </IconButton>
      </Stack>

      {/* Messages */}
      <Box ref={scrollRef} sx={{ flex: 1, overflowY: 'auto', px: 2, py: 2, bgcolor: (t) => (t.palette.mode === 'dark' ? 'background.default' : '#F6F8FA') }}>
        <Stack spacing={1.5}>
          <BotBubble>
            <RichText text={greeting} />
          </BotBubble>
          {msgs.length === 0 && (
            <Box sx={{ animation: `${msgIn} .4s ${EASE} both`, animationDelay: '.1s' }}>
              <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, display: 'block', mb: 1, ml: 0.5 }}>
                Questions fréquentes
              </Typography>
              <Stack spacing={0.75}>
                {contextual.map((e) => (
                  <SuggestionRow key={e.id} label={e.question} onClick={() => pickChip(e.id)} />
                ))}
              </Stack>
            </Box>
          )}
          {msgs.map((m) =>
            m.from === 'user' ? (
              <Box key={m.id} sx={{ alignSelf: 'flex-end', maxWidth: '82%', animation: `${msgIn} .25s ${EASE}` }}>
                <Box sx={{ px: 1.75, py: 1.1, borderRadius: '16px 16px 4px 16px', bgcolor: 'primary.main', color: '#fff' }}>
                  <Typography variant="body2" sx={{ lineHeight: 1.5, wordBreak: 'break-word' }}>{m.text}</Typography>
                </Box>
              </Box>
            ) : (
              <BotBubble key={m.id}>
                <RichText text={m.text} />
                {!!m.actions?.length && (
                  <Stack direction="row" flexWrap="wrap" useFlexGap gap={0.75} sx={{ mt: 1.25 }}>
                    {m.actions.map((a) => (
                      <ButtonBase
                        key={a.label}
                        onClick={() => runAction(a)}
                        sx={{
                          px: 1.5, py: 0.75, borderRadius: '10px', fontSize: 13, fontWeight: 600,
                          gap: 0.6, transition: `all .2s ${EASE}`,
                          ...(a.href?.includes('wa.me')
                            ? { bgcolor: '#25D366', color: '#fff', '&:hover': { bgcolor: '#1EBE5A' } }
                            : { bgcolor: 'primary.main', color: '#fff', '&:hover': { bgcolor: 'primary.dark', transform: 'translateY(-1px)' } }),
                        }}
                      >
                        {a.href?.includes('wa.me') ? <WhatsAppIcon sx={{ fontSize: 16 }} /> : a.href?.startsWith('mailto:') ? <EmailOutlinedIcon sx={{ fontSize: 16 }} /> : null}
                        {a.label}
                        {a.path && <ArrowForwardIcon sx={{ fontSize: 15 }} />}
                      </ButtonBase>
                    ))}
                  </Stack>
                )}
                {m.feedback && (
                  <Stack direction="row" alignItems="center" spacing={0.5} sx={{ mt: 1.25, pt: 1, borderTop: '1px solid', borderColor: 'divider' }}>
                    <Typography variant="caption" sx={{ color: 'text.secondary', flex: 1 }}>
                      {m.voted === 'up' ? 'Merci pour votre retour !' : m.voted === 'down' ? 'Merci, nous allons améliorer cette réponse.' : 'Cette réponse vous a aidé ?'}
                    </Typography>
                    {!m.voted && (
                      <>
                        <IconButton size="small" onClick={() => vote(m.id, 'up')} aria-label="Oui"><ThumbUpOutlinedIcon sx={{ fontSize: 16 }} /></IconButton>
                        <IconButton size="small" onClick={() => vote(m.id, 'down')} aria-label="Non"><ThumbDownOutlinedIcon sx={{ fontSize: 16 }} /></IconButton>
                      </>
                    )}
                  </Stack>
                )}
                {!!m.chips?.length && (
                  <Stack spacing={0.75} sx={{ mt: 1.25 }}>
                    {m.chips.map((c) => (
                      <SuggestionRow key={c.id} label={c.label} onClick={() => pickChip(c.id)} dense />
                    ))}
                  </Stack>
                )}
              </BotBubble>
            ),
          )}
          {typing && (
            <Box sx={{ alignSelf: 'flex-start', px: 1.75, py: 1.4, borderRadius: '16px 16px 16px 4px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', animation: `${msgIn} .2s ${EASE}` }}>
              <Stack direction="row" spacing={0.5}>
                {[0, 1, 2].map((i) => (
                  <Box key={i} sx={{ width: 7, height: 7, borderRadius: '4px', bgcolor: 'primary.main', animation: `${dot} 1.1s ${i * 0.15}s infinite ease-in-out` }} />
                ))}
              </Stack>
            </Box>
          )}
        </Stack>
      </Box>

      {/* Saisie */}
      <Box sx={{ p: 1.5, pb: phone ? 'calc(12px + env(safe-area-inset-bottom))' : 1.5, borderTop: '1px solid', borderColor: 'divider', bgcolor: 'background.paper' }}>
        <Stack
          direction="row"
          alignItems="center"
          spacing={1}
          sx={{
            pl: 1.75, pr: 0.5, py: 0.5, borderRadius: '24px', border: '1px solid', borderColor: 'divider',
            transition: `border-color .2s, box-shadow .2s`,
            '&:focus-within': { borderColor: 'primary.main', boxShadow: (t) => `0 0 0 3px ${t.palette.primary.main}22` },
          }}
        >
          <InputBase
            inputRef={inputRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
            placeholder="Écrivez votre question…"
            sx={{ flex: 1, fontSize: 14 }}
            inputProps={{ 'aria-label': 'Votre question', maxLength: 400 }}
          />
          <IconButton
            onClick={send}
            disabled={!input.trim() || typing}
            aria-label="Envoyer"
            sx={{
              width: 36, height: 36, bgcolor: 'primary.main', color: '#fff', transition: `all .2s ${EASE}`,
              '&:hover': { bgcolor: 'primary.dark' },
              '&.Mui-disabled': { bgcolor: 'action.disabledBackground', color: 'action.disabled' },
            }}
          >
            <SendRoundedIcon sx={{ fontSize: 18 }} />
          </IconButton>
        </Stack>
        <Typography variant="caption" sx={{ display: 'block', textAlign: 'center', color: 'text.secondary', mt: 0.75, fontSize: 11 }}>
          Besoin d’une personne ?{' '}
          <Box component="a" href={`${SUPPORT.whatsapp}`} target="_blank" rel="noopener" sx={{ color: 'primary.main', fontWeight: 600, textDecoration: 'none' }}>
            WhatsApp {SUPPORT.phone}
          </Box>
        </Typography>
      </Box>
    </Paper>
  );

  return (
    <>
      {open && panel}
      {!open && !hideFab && (
        <Tooltip title="Besoin d’aide ? Demandez à l’assistant" placement="left">
          <Fab
            color="primary"
            onClick={() => setOpen(true)}
            aria-label="Ouvrir l’assistant"
            sx={{
              position: 'fixed',
              right: { xs: 16, md: 24 },
              bottom: { xs: 'calc(88px + env(safe-area-inset-bottom))', md: 24 },
              zIndex: (t) => t.zIndex.speedDial,
              background: 'none',
              bgcolor: 'primary.main',
              boxShadow: '0 10px 28px rgba(13,148,136,.35)',
              animation: `${popIn} .4s ${EASE}${seen ? '' : `, ${ring} 2s 1s 3`}`,
              transition: `transform .2s ${EASE}`,
              '&:hover': { bgcolor: 'primary.dark', transform: 'scale(1.06)' },
            }}
          >
            <SmartToyOutlinedIcon />
          </Fab>
        </Tooltip>
      )}
    </>
  );
}

function BotBubble({ children }: { children: ReactNode }) {
  return (
    <Stack direction="row" spacing={1} alignItems="flex-end" sx={{ maxWidth: '92%', animation: `${msgIn} .3s ${EASE}` }}>
      <Avatar sx={{ width: 26, height: 26, bgcolor: 'primary.main', flexShrink: 0 }}>
        <SmartToyOutlinedIcon sx={{ fontSize: 15 }} />
      </Avatar>
      <Box sx={{ px: 1.75, py: 1.25, borderRadius: '16px 16px 16px 4px', bgcolor: 'background.paper', border: '1px solid', borderColor: 'divider', minWidth: 0 }}>
        {children}
      </Box>
    </Stack>
  );
}

function SuggestionRow({ label, onClick, dense }: { label: string; onClick: () => void; dense?: boolean }) {
  return (
    <ButtonBase
      onClick={onClick}
      sx={{
        justifyContent: 'space-between', textAlign: 'left', gap: 1, width: '100%',
        px: 1.5, py: dense ? 0.75 : 1, borderRadius: '12px', fontSize: 13, fontWeight: 500,
        color: 'primary.dark', bgcolor: (t) => `${t.palette.primary.main}0F`,
        border: '1px solid', borderColor: (t) => `${t.palette.primary.main}2E`,
        transition: `all .2s ${EASE}`,
        '&:hover': { bgcolor: (t) => `${t.palette.primary.main}1F`, transform: 'translateX(2px)' },
      }}
    >
      <span>{label}</span>
      <ArrowForwardIcon sx={{ fontSize: 15, opacity: 0.7 }} />
    </ButtonBase>
  );
}
