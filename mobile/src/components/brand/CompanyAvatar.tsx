import { useState } from 'react';
import { Image, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useAppSelector } from '../../store/hooks';
import { initials } from '../../utils/format';
import { colors } from '../../theme/colors';

/**
 * Icône de profil : logo de l'entreprise en priorité, sinon photo de l'utilisateur,
 * sinon initiales de l'entreprise sur un dégradé Stokeya.
 */
export default function CompanyAvatar({
  size = 40, ring = true, style,
}: { size?: number; ring?: boolean; style?: StyleProp<ViewStyle> }) {
  const user = useAppSelector((s) => s.auth.user);
  const [failed, setFailed] = useState<string | null>(null);
  const uri = [user?.company_logo, user?.avatar].find((u) => u && u !== failed) || null;
  const name = user?.company_name || user?.full_name || user?.email || 'S';
  const radius = size * 0.32;

  return (
    <View
      style={[
        styles.wrap,
        { width: size, height: size, borderRadius: radius },
        ring && styles.ring,
        style,
      ]}
    >
      {uri ? (
        <Image
          source={{ uri }}
          onError={() => setFailed(uri)}
          style={{ width: '100%', height: '100%', borderRadius: radius - 2 }}
          resizeMode={uri === user?.company_logo ? 'contain' : 'cover'}
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View style={[styles.fallback, { borderRadius: radius - 2 }]}>
          <Text style={[styles.initials, { fontSize: size * 0.38 }]} maxFontSizeMultiplier={1}>{initials(name)}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  ring: { borderWidth: 2, borderColor: colors.primarySoft, padding: 1 },
  fallback: { flex: 1, alignSelf: 'stretch', backgroundColor: colors.secondary, alignItems: 'center', justifyContent: 'center' },
  initials: { color: '#fff', fontWeight: '800', letterSpacing: -0.3 },
});
