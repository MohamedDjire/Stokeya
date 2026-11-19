import { Platform } from 'react-native';

export type UploadFile = { uri: string; name: string; type: string; webFile?: Blob };

/**
 * Ajoute un fichier à un FormData : sur Android / iOS on passe { uri, name, type },
 * sur web / Windows il faut un vrai Blob.
 */
export async function appendFile(form: FormData, field: string, file: UploadFile) {
  if (Platform.OS === 'web') {
    const blob = file.webFile || await (await fetch(file.uri)).blob();
    form.append(field, blob, file.name);
    return;
  }
  form.append(field, { uri: file.uri, name: file.name, type: file.type } as unknown as Blob);
}
