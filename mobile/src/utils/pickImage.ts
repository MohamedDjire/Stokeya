import { Platform } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Alert } from './alert';

export type PickedPhoto = { uri: string; mimeType?: string; name?: string; file?: Blob };

function toPhoto(asset: ImagePicker.ImagePickerAsset): PickedPhoto {
  return {
    uri: asset.uri,
    mimeType: asset.mimeType || 'image/jpeg',
    name: asset.fileName || undefined,
    // Sur web / Windows, le navigateur fournit le fichier réel (utile pour l'envoi).
    file: (asset as unknown as { file?: Blob }).file,
  };
}

/** Choisit une ou plusieurs photos dans la galerie (téléphone, tablette, web, Windows). */
export async function pickPhotos({ multiple = false, limit = 1, square = false } = {}): Promise<PickedPhoto[]> {
  if (Platform.OS !== 'web') {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted && perm.accessPrivileges !== 'limited') {
      Alert.alert('Photos', 'Autorisez l’accès à vos photos dans les réglages de l’appareil.');
      return [];
    }
  }
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    quality: 0.75,
    allowsMultipleSelection: multiple,
    selectionLimit: multiple ? limit : 1,
    // Le recadrage n'est pas compatible avec la sélection multiple.
    allowsEditing: !multiple && square && Platform.OS !== 'web',
    aspect: square ? [1, 1] : undefined,
  });
  if (result.canceled || !result.assets?.length) return [];
  return result.assets.slice(0, Math.max(1, limit)).map(toPhoto);
}

/** Prend une photo avec l'appareil (sur web, ouvre le sélecteur de fichiers). */
export async function takePhoto({ square = true } = {}): Promise<PickedPhoto | null> {
  if (Platform.OS === 'web') {
    const [photo] = await pickPhotos({ square });
    return photo || null;
  }
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) {
    Alert.alert('Appareil photo', 'Autorisez l’accès à l’appareil photo dans les réglages de l’appareil.');
    return null;
  }
  const result = await ImagePicker.launchCameraAsync({
    mediaTypes: ['images'], quality: 0.75, allowsEditing: square, aspect: square ? [1, 1] : undefined,
  });
  if (result.canceled || !result.assets?.length) return null;
  return toPhoto(result.assets[0]);
}
