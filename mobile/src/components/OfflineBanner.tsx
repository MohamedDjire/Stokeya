import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { flushOfflineQueue } from '../offline/sync';
import { getOfflineQueue } from '../offline/storage';
import { colors, radius, spacing } from '../theme/colors';

/** Bandeau réseau : hors ligne, ventes en attente, synchronisation terminée. */
export default function OfflineBanner({ onSynced }: { onSynced?: () => void }) {
  const [online, setOnline] = useState(true);
  const [pending, setPending] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const refreshPending = async () => setPending((await getOfflineQueue()).length);

  useEffect(() => {
    void refreshPending();
    const unsub = NetInfo.addEventListener((state) => {
      const next = Boolean(state.isConnected && state.isInternetReachable !== false);
      setOnline(next);
      if (!next) return;
      setSyncing(true);
      flushOfflineQueue()
        .then((r) => {
          if (r.synced > 0) {
            setMessage(`${r.synced} vente(s) hors ligne synchronisée(s)`);
            onSynced?.();
            setTimeout(() => setMessage(null), 5000);
          }
        })
        .finally(() => {
          setSyncing(false);
          void refreshPending();
        });
    });
    return unsub;
  }, [onSynced]);

  if (online && pending === 0 && !message && !syncing) return null;

  const tone = !online
    ? { bg: colors.warningSoft, fg: colors.warning, icon: 'cloud-off-outline' as const, text: `Hors ligne · les ventes en espèces sont gardées sur l’appareil${pending ? ` (${pending} en attente)` : ''}.` }
    : syncing
      ? { bg: colors.infoSoft, fg: colors.info, icon: 'sync' as const, text: 'Synchronisation des ventes hors ligne…' }
      : message
        ? { bg: colors.successSoft, fg: colors.success, icon: 'check-circle-outline' as const, text: message }
        : { bg: colors.infoSoft, fg: colors.info, icon: 'cloud-upload-outline' as const, text: `${pending} vente(s) en attente de synchronisation.` };

  return (
    <View style={[styles.banner, { backgroundColor: tone.bg }]} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <MaterialCommunityIcons name={tone.icon} size={20} color={tone.fg} />
      <Text style={[styles.text, { color: colors.text }]}>{tone.text}</Text>
      {message ? (
        <Pressable onPress={() => setMessage(null)} accessibilityRole="button" accessibilityLabel="Fermer" hitSlop={10}>
          <MaterialCommunityIcons name="close" size={18} color={tone.fg} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2, marginHorizontal: spacing.md, marginTop: spacing.md,
    paddingHorizontal: spacing.md - 2, paddingVertical: spacing.sm + 2, borderRadius: radius.md,
  },
  text: { flex: 1, fontSize: 13.5, lineHeight: 19, fontWeight: '600' },
});
