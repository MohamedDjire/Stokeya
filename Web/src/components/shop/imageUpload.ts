/**
 * Réduit une image côté navigateur avant envoi (rapide même en 3G).
 * - `maxSide` : plus grand côté en pixels
 * - `keepAlpha` : PNG pour garder la transparence (logos), sinon JPEG
 */
export async function prepareImage(
  file: File,
  { maxSide = 2000, keepAlpha = false }: { maxSide?: number; keepAlpha?: boolean } = {},
): Promise<{ blob: Blob; name: string }> {
  const untouched = { blob: file as Blob, name: file.name };
  if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.type === 'image/svg+xml') {
    return untouched;
  }
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    if (scale === 1 && file.size < 1.5 * 1024 * 1024) {
      bitmap.close();
      return untouched;
    }
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const type = keepAlpha ? 'image/png' : 'image/jpeg';
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.86));
    if (!blob) return untouched;
    const base = file.name.replace(/\.[^.]+$/, '') || 'image';
    return { blob, name: `${base}.${keepAlpha ? 'png' : 'jpg'}` };
  } catch {
    return untouched;
  }
}

export const MAX_UPLOAD_BYTES = 8 * 1024 * 1024;
export const ACCEPTED_IMAGES = 'image/jpeg,image/png,image/webp';
