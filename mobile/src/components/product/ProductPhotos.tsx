import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { colors, radius, spacing, type } from '../../theme/colors';
import { pickPhotos, takePhoto, type PickedPhoto } from '../../utils/pickImage';
import { tap } from '../../utils/haptics';

export const MAX_PRODUCT_IMAGES = 10;

/** Photo du formulaire : existante (id serveur) ou nouvelle (photo locale à envoyer). */
export type PhotoSlot = { key: string; id?: number; uri: string; photo?: PickedPhoto };

let seq = 0;
const newKey = () => `photo-${(seq += 1)}`;

export function slotsFromPhotos(photos: PickedPhoto[]): PhotoSlot[] {
  return photos.map((p) => ({ key: newKey(), uri: p.uri, photo: p }));
}

type Props = { slots: PhotoSlot[]; onChange: (slots: PhotoSlot[]) => void };

/** Jusqu'à 10 photos : la première est la photo principale (boutique, caisse, listes). */
export default function ProductPhotos({ slots, onChange }: Props) {
  const room = MAX_PRODUCT_IMAGES - slots.length;

  const addFromCamera = async () => {
    const photo = await takePhoto({ square: true });
    if (photo) onChange([...slots, ...slotsFromPhotos([photo])].slice(0, MAX_PRODUCT_IMAGES));
  };
  const addFromGallery = async () => {
    const photos = await pickPhotos({ multiple: true, limit: room });
    if (photos.length) onChange([...slots, ...slotsFromPhotos(photos)].slice(0, MAX_PRODUCT_IMAGES));
  };
  const makeMain = (index: number) => {
    if (index === 0) return;
    tap();
    const next = [...slots];
    const [item] = next.splice(index, 1);
    next.unshift(item);
    onChange(next);
  };
  const remove = (key: string) => {
    tap();
    onChange(slots.filter((s) => s.key !== key));
  };

  if (slots.length === 0) {
    return (
      <View style={styles.emptyRow}>
        <AddTile big icon="camera-outline" label="Prendre une photo" onPress={addFromCamera} />
        <AddTile big icon="image-multiple-outline" label={`Galerie · jusqu’à ${MAX_PRODUCT_IMAGES}`} onPress={addFromGallery} />
      </View>
    );
  }

  return (
    <View>
      <View style={styles.grid}>
        {slots.map((slot, index) => (
          <View key={slot.key} style={styles.cell}>
            <Pressable
              onPress={() => makeMain(index)}
              accessibilityRole="button"
              accessibilityLabel={index === 0 ? 'Photo principale' : `Photo ${index + 1}`}
              accessibilityHint={index === 0 ? undefined : 'Touchez pour en faire la photo principale'}
              style={[styles.thumbWrap, index === 0 && styles.thumbMain]}
            >
              <Image source={{ uri: slot.uri }} style={styles.thumb} accessibilityIgnoresInvertColors />
              {index === 0 ? (
                <View style={styles.mainBadge}>
                  <MaterialCommunityIcons name="star" size={11} color="#fff" />
                  <Text style={styles.mainBadgeText}>Principale</Text>
                </View>
              ) : null}
            </Pressable>
            <Pressable
              onPress={() => remove(slot.key)}
              accessibilityRole="button"
              accessibilityLabel={`Retirer la photo ${index + 1}`}
              hitSlop={10}
              style={styles.remove}
            >
              <MaterialCommunityIcons name="close" size={14} color="#fff" />
            </Pressable>
          </View>
        ))}
        {room > 0 ? (
          <>
            <View style={styles.cell}><AddTile icon="camera-plus-outline" label="Photo" onPress={addFromCamera} /></View>
            <View style={styles.cell}><AddTile icon="image-plus" label="Galerie" onPress={addFromGallery} /></View>
          </>
        ) : null}
      </View>
      <Text style={styles.hint} maxFontSizeMultiplier={1.4}>
        {slots.length}/{MAX_PRODUCT_IMAGES} photos · touchez une photo pour la mettre en principale.
      </Text>
    </View>
  );
}

function AddTile({ icon, label, onPress, big }: { icon: keyof typeof MaterialCommunityIcons.glyphMap; label: string; onPress: () => void; big?: boolean }) {
  return (
    <Pressable
      onPress={() => { tap(); onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [big ? styles.bigTile : styles.tile, pressed && { opacity: 0.7 }]}
    >
      <MaterialCommunityIcons name={icon} size={big ? 30 : 22} color={colors.primary} />
      <Text style={[styles.tileText, big && styles.bigTileText]} numberOfLines={2} maxFontSizeMultiplier={1.3}>{label}</Text>
    </Pressable>
  );
}

const CELL = '22.5%';

const styles = StyleSheet.create({
  emptyRow: { flexDirection: 'row', gap: spacing.sm + 2 },
  bigTile: {
    flex: 1, minHeight: 112, alignItems: 'center', justifyContent: 'center', gap: 6, padding: spacing.md,
    borderRadius: radius.lg, borderWidth: 2, borderStyle: 'dashed', borderColor: `${colors.primary}66`,
    backgroundColor: colors.primarySoft,
  },
  bigTileText: { fontSize: 14, color: colors.text },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm + 2 },
  cell: { width: CELL, aspectRatio: 1 },
  thumbWrap: { flex: 1, borderRadius: radius.md, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, backgroundColor: colors.secondarySoft },
  thumbMain: { borderWidth: 2.5, borderColor: colors.primary },
  thumb: { width: '100%', height: '100%' },
  mainBadge: {
    position: 'absolute', left: 4, right: 4, bottom: 4, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 3, paddingVertical: 2, borderRadius: 6, backgroundColor: colors.primary,
  },
  mainBadgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  remove: {
    position: 'absolute', top: -6, right: -6, width: 24, height: 24, borderRadius: 12,
    backgroundColor: 'rgba(11,31,58,0.85)', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#fff',
  },
  tile: {
    flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2, borderRadius: radius.md,
    borderWidth: 1.5, borderStyle: 'dashed', borderColor: `${colors.primary}77`, backgroundColor: colors.surface,
  },
  tileText: { fontSize: 11, fontWeight: '700', color: colors.primaryDark, textAlign: 'center' },
  hint: { ...type.caption, color: colors.textMuted, marginTop: spacing.sm, fontWeight: '500' },
});
