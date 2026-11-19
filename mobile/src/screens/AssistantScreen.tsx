import { type ComponentRef, useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  KeyboardAvoidingView,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  TextInput,
  View,
} from 'react-native';
import { IconButton, Text } from 'react-native-paper';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PageHeader } from '../components/ui/Page';
import { useAppSelector } from '../store/hooks';
import { fetchSubscription, type Subscription } from '../api/subscription';
import { colors } from '../theme/colors';
import type { AppStackParamList } from '../navigation/types';
import {
  answer,
  byId,
  suggestionsFor,
  SUPPORT,
  type AssistantAction,
  type KnowledgeEntry,
} from '../assistant/knowledge';

type Msg =
  | { id: string; from: 'user'; text: string }
  | { id: string; from: 'bot'; text: string; actions?: AssistantAction[]; chips?: { id: string; label: string }[]; feedback?: boolean; voted?: 'up' | 'down' };

const STORE_KEY = 'stokeya_assistant_v1';
const uid = () => Math.random().toString(36).slice(2, 10);

/** Onglets imbriqués dans MainTabs selon la route web. */
const TAB_FOR_PATH: Record<string, string> = { '/': 'Accueil', '/products': 'Produits', '/stock': 'Stock', '/pos': 'Caisse' };

function RichText({ text }: { text: string }) {
  const inline = (line: string, key: string) =>
    line.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
      part.startsWith('**') && part.endsWith('**') ? (
        <Text key={`${key}-${i}`} style={styles.bold}>{part.slice(2, -2)}</Text>
      ) : (
        <Text key={`${key}-${i}`}>{part}</Text>
      ),
    );
  return (
    <View style={{ gap: 5 }}>
      {text.split('\n').filter(Boolean).map((line, i) => {
        const num = line.match(/^(\d+)\.\s+(.*)$/);
        const bullet = line.match(/^[•-]\s+(.*)$/);
        if (num || bullet) {
          return (
            <View key={i} style={styles.stepRow}>
              <View style={[styles.stepBadge, !num && styles.bulletBadge]}>
                <Text style={[styles.stepNum, !num && { color: colors.primary }]}>{num ? num[1] : '•'}</Text>
              </View>
              <Text style={styles.msgText}>{inline(num ? num[2] : bullet![1], `l${i}`)}</Text>
            </View>
          );
        }
        return <Text key={i} style={styles.msgText}>{inline(line, `l${i}`)}</Text>;
      })}
    </View>
  );
}

function FadeIn({ children, style }: { children: React.ReactNode; style?: object }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(v, { toValue: 1, duration: 260, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [v]);
  return (
    <Animated.View style={[style, { opacity: v, transform: [{ translateY: v.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }] }]}>
      {children}
    </Animated.View>
  );
}

function TypingDots() {
  const vals = useRef([0, 1, 2].map(() => new Animated.Value(0.3))).current;
  useEffect(() => {
    const anims = vals.map((v, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(i * 150),
          Animated.timing(v, { toValue: 1, duration: 300, useNativeDriver: true }),
          Animated.timing(v, { toValue: 0.3, duration: 300, useNativeDriver: true }),
          Animated.delay((2 - i) * 150),
        ]),
      ),
    );
    anims.forEach((a) => a.start());
    return () => anims.forEach((a) => a.stop());
  }, [vals]);
  return (
    <View style={[styles.botBubble, styles.typing]}>
      {vals.map((v, i) => <Animated.View key={i} style={[styles.dot, { opacity: v }]} />)}
    </View>
  );
}

export default function AssistantScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<AppStackParamList>>();
  const insets = useSafeAreaInsets();
  const { user } = useAppSelector((s) => s.auth);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const loaded = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(STORE_KEY)
      .then((raw) => { if (raw) setMsgs((JSON.parse(raw) as Msg[]).slice(-60)); })
      .catch(() => undefined)
      .finally(() => { loaded.current = true; });
    fetchSubscription().then(setSubscription).catch(() => undefined);
    return () => clearTimeout(timer.current);
  }, []);

  useEffect(() => {
    if (loaded.current) AsyncStorage.setItem(STORE_KEY, JSON.stringify(msgs.slice(-60))).catch(() => undefined);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 60);
  }, [msgs, typing]);

  const subscriptionLine = useCallback(() => {
    if (!subscription) return '';
    if (!subscription.is_valid) return `\nVotre situation : **${subscription.plan_name}**, abonnement **expiré**. Vos données sont conservées.`;
    const days = (subscription as Subscription & { days_remaining?: number | null }).days_remaining;
    const p = subscription.usage?.products as { used: number; limit: number; unlimited: boolean } | undefined;
    const usage = p && !p.unlimited ? ` Produits utilisés : ${p.used} / ${p.limit}.` : '';
    return `\nVotre situation : pack **${(subscription.plan_name || '').replace(/^pack\s+/i, '')}**${days != null ? `, encore **${days} jour${days > 1 ? 's' : ''}**` : ''}.${usage}`;
  }, [subscription]);

  const botFromEntry = useCallback((entry: KnowledgeEntry, alternatives: KnowledgeEntry[] = []): Msg => {
    const live = ['plans', 'renew', 'product-limit'].includes(entry.id) ? subscriptionLine() : '';
    const ids = [...new Set([...alternatives.map((a) => a.id), ...(entry.related || [])])].filter((id) => id !== entry.id);
    const chips = ids.slice(0, 3).map((id) => byId(id)).filter(Boolean).map((e) => ({ id: e!.id, label: e!.question }));
    // Sur mobile, on ne garde que les actions qui mènent quelque part.
    const actions = entry.actions?.filter((a) => a.href || a.screen);
    return { id: uid(), from: 'bot', text: entry.answer + live, actions, chips, feedback: entry.id !== 'contact' };
  }, [subscriptionLine]);

  const reply = useCallback((userText: string, forced?: KnowledgeEntry) => {
    setMsgs((m) => [...m, { id: uid(), from: 'user', text: userText }]);
    setTyping(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      let bot: Msg;
      if (forced) bot = botFromEntry(forced);
      else {
        const r = answer(userText);
        if (r.kind === 'answer') bot = botFromEntry(r.entry, r.alternatives);
        else if (r.kind === 'smalltalk') bot = { id: uid(), from: 'bot', text: r.text, chips: r.suggestions.map((e) => ({ id: e.id, label: e.question })) };
        else bot = {
          id: uid(), from: 'bot',
          text: 'Je n’ai pas bien compris. Essayez avec d’autres mots (par ex. « ajouter du stock » ou « vendre à crédit »), choisissez un sujet ci-dessous, ou écrivez à l’équipe.',
          chips: r.suggestions.map((e) => ({ id: e.id, label: e.question })),
        };
      }
      setTyping(false);
      setMsgs((m) => [...m, bot]);
    }, 450 + Math.min(600, userText.length * 12));
  }, [botFromEntry]);

  const send = () => {
    const t = input.trim();
    if (!t || typing) return;
    setInput('');
    reply(t);
  };

  const pick = (id: string) => {
    const e = byId(id);
    if (e && !typing) reply(e.question, e);
  };

  const vote = (id: string, v: 'up' | 'down') => {
    setMsgs((m) => m.map((x) => (x.id === id && x.from === 'bot' ? { ...x, voted: v } : x)));
    if (v === 'down') {
      const c = byId('contact')!;
      setTyping(true);
      timer.current = setTimeout(() => {
        setTyping(false);
        setMsgs((m) => [...m, { id: uid(), from: 'bot', text: `Désolé de ne pas avoir pu vous aider. ${c.answer}`, actions: c.actions }]);
      }, 500);
    }
  };

  const run = (a: AssistantAction) => {
    if (a.href) { Linking.openURL(a.href).catch(() => undefined); return; }
    if (!a.screen) return;
    if (a.screen === 'MainTabs' || a.screen === 'POS') {
      const base = (a.path || '/').split('?')[0];
      const tab = a.screen === 'POS' ? 'Caisse' : TAB_FOR_PATH[base] || 'Accueil';
      (navigation as unknown as { navigate: (n: string, p?: object) => void }).navigate('MainTabs', { screen: tab });
      return;
    }
    (navigation as unknown as { navigate: (n: string) => void }).navigate(a.screen);
  };

  const greeting = `Bonjour${user?.first_name ? ` ${user.first_name}` : ''} 👋\nJe suis l’assistant Stokeya. Je réponds tout de suite à vos questions : produits, caisse, stock, boutique en ligne, abonnement…`;

  const BotRow = ({ children }: { children: React.ReactNode }) => (
    <FadeIn style={styles.botRow}>
      <View style={styles.botAvatar}><MaterialCommunityIcons name="robot-happy-outline" size={15} color="#fff" /></View>
      <View style={styles.botBubble}>{children}</View>
    </FadeIn>
  );

  const Suggestion = ({ id, label }: { id: string; label: string }) => (
    <Pressable onPress={() => pick(id)} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.suggestion, pressed && { opacity: 0.6 }]}>
      <Text style={styles.suggestionText}>{label}</Text>
      <MaterialCommunityIcons name="arrow-right" size={15} color={colors.primaryDark} />
    </Pressable>
  );

  return (
    <View style={styles.container}>
      <PageHeader
        title="Assistant Stokeya"
        subtitle="Répond instantanément · 24h/24"
        leading={(
          <View style={styles.headerAvatar} accessibilityElementsHidden importantForAccessibility="no">
            <MaterialCommunityIcons name="robot-happy-outline" size={20} color="#fff" />
            <View style={styles.online} />
          </View>
        )}
        actions={[{ icon: 'restart', label: 'Nouvelle conversation', onPress: () => { clearTimeout(timer.current); setTyping(false); setMsgs([]); } }]}
      />

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView ref={scrollRef} contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled" accessibilityLiveRegion="polite">
          <BotRow><RichText text={greeting} /></BotRow>
          {msgs.length === 0 && (
            <FadeIn style={{ gap: 6 }}>
              <Text style={styles.caption}>Questions fréquentes</Text>
              {suggestionsFor('').map((e) => <Suggestion key={e.id} id={e.id} label={e.question} />)}
            </FadeIn>
          )}
          {msgs.map((m) =>
            m.from === 'user' ? (
              <FadeIn key={m.id} style={styles.userRow}>
                <View style={styles.userBubble}><Text style={styles.userText}>{m.text}</Text></View>
              </FadeIn>
            ) : (
              <BotRow key={m.id}>
                <RichText text={m.text} />
                {!!m.actions?.length && (
                  <View style={styles.actions}>
                    {m.actions.map((a) => {
                      const wa = a.href?.includes('wa.me');
                      return (
                        <Pressable key={a.label} onPress={() => run(a)} accessibilityRole={a.href ? 'link' : 'button'} accessibilityLabel={a.label} style={({ pressed }) => [styles.action, wa && { backgroundColor: '#25D366' }, pressed && { opacity: 0.75 }]}>
                          {wa && <MaterialCommunityIcons name="whatsapp" size={15} color="#fff" />}
                          {a.href?.startsWith('mailto:') && <MaterialCommunityIcons name="email-outline" size={15} color="#fff" />}
                          <Text style={styles.actionText}>{a.label}</Text>
                          {!a.href && <MaterialCommunityIcons name="arrow-right" size={14} color="#fff" />}
                        </Pressable>
                      );
                    })}
                  </View>
                )}
                {m.feedback && (
                  <View style={styles.feedback}>
                    <Text style={styles.feedbackText}>
                      {m.voted === 'up' ? 'Merci pour votre retour !' : m.voted === 'down' ? 'Merci, nous allons améliorer cette réponse.' : 'Cette réponse vous a aidé ?'}
                    </Text>
                    {!m.voted && (
                      <>
                        <IconButton icon="thumb-up-outline" size={18} onPress={() => vote(m.id, 'up')} style={styles.voteBtn} accessibilityLabel="Réponse utile" />
                        <IconButton icon="thumb-down-outline" size={18} onPress={() => vote(m.id, 'down')} style={styles.voteBtn} accessibilityLabel="Réponse pas utile" />
                      </>
                    )}
                  </View>
                )}
                {!!m.chips?.length && (
                  <View style={{ gap: 6, marginTop: 10 }}>
                    {m.chips.map((c) => <Suggestion key={c.id} id={c.id} label={c.label} />)}
                  </View>
                )}
              </BotRow>
            ),
          )}
          {typing && <FadeIn style={styles.botRow}><View style={[styles.botAvatar, { opacity: 0 }]} /><TypingDots /></FadeIn>}
        </ScrollView>

        <View style={[styles.inputBar, { paddingBottom: 10 + insets.bottom }]}>
          <View style={styles.inputWrap}>
            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder="Écrivez votre question…"
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              onSubmitEditing={send}
              returnKeyType="send"
              maxLength={400}
              accessibilityLabel="Votre question"
              maxFontSizeMultiplier={1.5}
            />
            <Pressable onPress={send} disabled={!input.trim() || typing} accessibilityRole="button" accessibilityLabel="Envoyer" accessibilityState={{ disabled: !input.trim() || typing }} style={[styles.sendBtn, (!input.trim() || typing) && { backgroundColor: colors.border }]}>
              <MaterialCommunityIcons name="send" size={18} color="#fff" />
            </Pressable>
          </View>
          <Pressable onPress={() => Linking.openURL(SUPPORT.whatsapp).catch(() => undefined)} accessibilityRole="link" style={{ minHeight: 32, justifyContent: 'center' }}>
            <Text style={styles.human}>Besoin d’une personne ? <Text style={{ color: colors.primary, fontWeight: '700' }}>WhatsApp {SUPPORT.phone}</Text></Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  headerAvatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginLeft: 4 },
  online: { position: 'absolute', right: 0, bottom: 0, width: 10, height: 10, borderRadius: 5, backgroundColor: '#4ADE80', borderWidth: 2, borderColor: '#fff' },
  list: { padding: 16, gap: 12, width: '100%', maxWidth: 820, alignSelf: 'center' },
  caption: { fontSize: 12, fontWeight: '600', color: colors.textMuted, marginLeft: 4, marginBottom: 2 },
  botRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, maxWidth: '94%' },
  botAvatar: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  botBubble: { flexShrink: 1, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, paddingHorizontal: 14, paddingVertical: 10, borderTopLeftRadius: 16, borderTopRightRadius: 16, borderBottomRightRadius: 16, borderBottomLeftRadius: 4 },
  typing: { flexDirection: 'row', gap: 5, paddingVertical: 14 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.primary },
  msgText: { flexShrink: 1, fontSize: 15, lineHeight: 22, color: colors.text },
  bold: { fontWeight: '700' },
  stepRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  stepBadge: { minWidth: 20, height: 20, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  bulletBadge: { backgroundColor: 'transparent' },
  stepNum: { fontSize: 11, fontWeight: '700', color: '#fff' },
  userRow: { alignSelf: 'flex-end', maxWidth: '82%' },
  userBubble: { backgroundColor: colors.primary, paddingHorizontal: 14, paddingVertical: 9, borderTopLeftRadius: 16, borderTopRightRadius: 16, borderBottomLeftRadius: 16, borderBottomRightRadius: 4 },
  userText: { color: '#fff', fontSize: 15, lineHeight: 21 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 40, backgroundColor: colors.primary, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 10 },
  actionText: { color: '#fff', fontSize: 13, fontWeight: '600' },
  feedback: { flexDirection: 'row', alignItems: 'center', marginTop: 10, paddingTop: 4, borderTopWidth: 1, borderTopColor: colors.border },
  feedbackText: { flex: 1, fontSize: 12, color: colors.textMuted },
  voteBtn: { margin: 0 },
  suggestion: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 44, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12, backgroundColor: 'rgba(13,148,136,0.07)', borderWidth: 1, borderColor: 'rgba(13,148,136,0.2)' },
  suggestionText: { flex: 1, fontSize: 13, fontWeight: '500', color: colors.primaryDark },
  inputBar: { paddingHorizontal: 12, paddingTop: 10, backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border },
  inputWrap: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: colors.border, borderRadius: 24, paddingLeft: 14, paddingRight: 4, paddingVertical: 4 },
  input: { flex: 1, fontSize: 14, color: colors.text, paddingVertical: Platform.OS === 'ios' ? 8 : 4 },
  sendBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  human: { textAlign: 'center', fontSize: 12, color: colors.textMuted, marginTop: 4 },
});
