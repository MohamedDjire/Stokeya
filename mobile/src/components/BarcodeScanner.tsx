import { useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Button, LoadingView } from './ui/kit';
import { colors, radius, spacing, type } from '../theme/colors';
import { success as hapticSuccess } from '../utils/haptics';

type Props = {
  onScan: (code: string) => void;
  onClose: () => void;
  /** Caisse : on continue de scanner après chaque article (anti-doublon 1,5 s). */
  continuous?: boolean;
  title?: string;
};

export default function BarcodeScanner({ onScan, onClose, continuous = false, title = 'Scanner un code-barres' }: Props) {
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [last, setLast] = useState<string | null>(null);
  const [count, setCount] = useState(0);
  const lock = useRef<{ code: string; at: number } | null>(null);
  const done = useRef(false);

  const handle = (data: string) => {
    const now = Date.now();
    if (done.current) return;
    if (lock.current && lock.current.code === data && now - lock.current.at < 1500) return;
    lock.current = { code: data, at: now };
    hapticSuccess();
    setLast(data);
    setCount((c) => c + 1);
    if (!continuous) done.current = true;
    onScan(data);
  };

  if (!permission) return <View style={styles.dark}><LoadingView variant="spinner" label="Ouverture de la caméra…" /></View>;

  if (!permission.granted) {
    return (
      <View style={styles.center}>
        <View style={styles.permIcon}><MaterialCommunityIcons name="camera-outline" size={40} color={colors.primary} /></View>
        <Text style={styles.permTitle}>Autoriser la caméra</Text>
        <Text style={styles.permText}>Stokeya utilise la caméra uniquement pour lire les codes-barres de vos produits.</Text>
        <Button label="Autoriser" icon="check" onPress={() => void requestPermission()} style={{ alignSelf: 'stretch', marginTop: spacing.lg }} />
        <Button label="Annuler" variant="ghost" onPress={onClose} style={{ alignSelf: 'stretch', marginTop: spacing.sm }} />
      </View>
    );
  }

  return (
    <View style={styles.dark}>
      <CameraView
        style={StyleSheet.absoluteFill}
        facing="back"
        enableTorch={torch}
        barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128', 'code39', 'code93', 'itf14', 'qr'] }}
        onBarcodeScanned={({ data }) => handle(data)}
      />
      <View style={styles.top}>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Fermer le scanner" style={styles.round}>
          <MaterialCommunityIcons name="close" size={24} color="#fff" />
        </Pressable>
        <Text style={styles.title} accessibilityRole="header">{title}</Text>
        {Platform.OS !== 'web' ? (
          <Pressable
            onPress={() => setTorch((t) => !t)}
            accessibilityRole="switch"
            accessibilityState={{ checked: torch }}
            accessibilityLabel="Lampe torche"
            style={[styles.round, torch && { backgroundColor: colors.accent }]}
          >
            <MaterialCommunityIcons name={torch ? 'flashlight' : 'flashlight-off'} size={22} color="#fff" />
          </Pressable>
        ) : <View style={{ width: 48 }} />}
      </View>
      <View style={styles.frameWrap} pointerEvents="none">
        <View style={styles.frame}>
          <View style={[styles.corner, styles.tl]} />
          <View style={[styles.corner, styles.tr]} />
          <View style={[styles.corner, styles.bl]} />
          <View style={[styles.corner, styles.br]} />
        </View>
        <Text style={styles.hint}>Placez le code-barres dans le cadre</Text>
      </View>
      <View style={styles.bottom} accessibilityLiveRegion="polite">
        {last ? (
          <View style={styles.result}>
            <MaterialCommunityIcons name="check-circle" size={20} color="#4ADE80" />
            <Text style={styles.resultText} numberOfLines={1}>
              {continuous ? `${count} scanné${count > 1 ? 's' : ''} · dernier : ${last}` : last}
            </Text>
          </View>
        ) : null}
        {continuous ? <Button label="Terminé" icon="check" onPress={onClose} size="lg" /> : null}
      </View>
    </View>
  );
}

const C = 28;
const styles = StyleSheet.create({
  dark: { flex: 1, backgroundColor: '#000' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, backgroundColor: colors.surface },
  permIcon: { width: 88, height: 88, borderRadius: 44, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: spacing.lg },
  permTitle: { ...type.title, color: colors.text, textAlign: 'center' },
  permText: { ...type.body, color: colors.textMuted, textAlign: 'center', marginTop: spacing.sm, maxWidth: 320 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: spacing.md, gap: spacing.sm },
  round: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, color: '#fff', fontSize: 16, fontWeight: '700', textAlign: 'center' },
  frameWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  frame: { width: '78%', maxWidth: 340, aspectRatio: 1.6 },
  corner: { position: 'absolute', width: C, height: C, borderColor: '#fff' },
  tl: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: radius.md },
  tr: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: radius.md },
  bl: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: radius.md },
  br: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: radius.md },
  hint: { color: '#fff', marginTop: spacing.lg, fontSize: 14, fontWeight: '600', textShadowColor: '#000', textShadowRadius: 6 },
  bottom: { padding: spacing.md, paddingBottom: spacing.xl, gap: spacing.sm },
  result: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm + 4,
    borderRadius: radius.md, backgroundColor: 'rgba(0,0,0,0.6)',
  },
  resultText: { flex: 1, color: '#fff', fontWeight: '700' },
});
