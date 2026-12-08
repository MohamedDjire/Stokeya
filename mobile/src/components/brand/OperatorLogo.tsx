import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path, Rect, Text as SvgText } from 'react-native-svg';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { OPERATORS, operatorFor, type OperatorCode } from '../../payments/operators';

/** Logos officiels fournis ; les autres opérateurs ont un emblème aux couleurs de la marque. */
const OFFICIAL: Partial<Record<OperatorCode, number>> = {
  wave: require('../../../assets/payments/wave.png'),
  orange_money: require('../../../assets/payments/orange-money.png'),
};

/**
 * Logo d'un opérateur de paiement (Wave, Orange Money, MTN, Moov…).
 * `code` accepte aussi un code SasPay (« orange_ci », « mtn_bj »…).
 */
export default function OperatorLogo({
  code, size = 36, style,
}: { code: OperatorCode | string; size?: number; style?: StyleProp<ViewStyle> }) {
  const op = operatorFor(code);
  const r = size * 0.26;
  const frame = [styles.frame, { width: size, height: size, borderRadius: r }, style];

  if (!op) {
    return (
      <View style={[frame, { backgroundColor: '#E6F6F4' }]}>
        <MaterialCommunityIcons name="cellphone-nfc" size={size * 0.55} color="#0F766E" />
      </View>
    );
  }
  const src = OFFICIAL[op.code];
  if (src) {
    return (
      <View style={[frame, { backgroundColor: '#fff' }]} accessibilityLabel={op.label} accessible>
        <Image source={src} style={{ width: size * (op.code === 'wave' ? 1 : 0.86), height: size * (op.code === 'wave' ? 1 : 0.86) }} resizeMode="contain" />
      </View>
    );
  }
  if (op.code === 'card') {
    return (
      <View style={[frame, { backgroundColor: op.bg }]} accessibilityLabel={op.label} accessible>
        <MaterialCommunityIcons name="credit-card-chip-outline" size={size * 0.58} color="#fff" />
      </View>
    );
  }
  const len = op.mark.length;
  const fontSize = len <= 1 ? 30 : len <= 2 ? 24 : len <= 3 ? 19 : len <= 4 ? 16 : len <= 6 ? 12.5 : 10.5;
  return (
    <View style={[frame, { backgroundColor: 'transparent' }]} accessibilityLabel={op.label} accessible>
      <Svg width={size} height={size} viewBox="0 0 48 48">
        <Rect x="0" y="0" width="48" height="48" rx="12.5" fill={op.bg} />
        {/* reflet discret pour un rendu « app » */}
        <Path d="M0 12.5A12.5 12.5 0 0 1 12.5 0h23A12.5 12.5 0 0 1 48 12.5V20C34 26 14 26 0 20Z" fill="#fff" opacity={0.12} />
        {op.code === 'mtn_money' ? (
          <Rect x="5" y="13" width="38" height="22" rx="11" fill="none" stroke={op.fg} strokeWidth={2.2} />
        ) : null}
        <SvgText
          x="24"
          y={24 + fontSize * 0.36}
          fill={op.fg}
          fontSize={fontSize}
          fontWeight="800"
          textAnchor="middle"
          letterSpacing={len > 3 ? -0.4 : 0}
        >
          {op.mark}
        </SvgText>
      </Svg>
    </View>
  );
}

export function operatorLabel(code: string): string {
  return operatorFor(code)?.label || OPERATORS[code as OperatorCode]?.label || code;
}

const styles = StyleSheet.create({
  frame: {
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(11,31,58,0.12)',
  },
});
