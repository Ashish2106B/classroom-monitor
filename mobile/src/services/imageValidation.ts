import type { ImagePickerAsset } from 'expo-image-picker';

export const maximumImageFileSizeBytes = 10 * 1024 * 1024;
export const maximumImagePixelCount = 20_000_000;

export type ValidatedImageAsset = {
  uri: string;
  fileName: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  fileSizeBytes: number | null;
};

export type ImageValidationResult =
  | { valid: true; image: ValidatedImageAsset }
  | { valid: false; message: string };

const extensions: Record<string, ValidatedImageAsset['mimeType']> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

function safeFilename(asset: ImagePickerAsset, mimeType: ValidatedImageAsset['mimeType']): string {
  const fallbackExtension = mimeType === 'image/jpeg' ? 'jpg' : mimeType.split('/')[1];
  const sourceName = asset.fileName?.split(/[\\/]/).pop()?.trim();
  const cleaned = sourceName?.replace(/[\u0000-\u001f\u007f]/g, '').replace(/\.[^.]*$/, '').slice(0, 110);
  return `${cleaned || 'classroom-image'}.${fallbackExtension}`;
}

function resolveMimeType(asset: ImagePickerAsset): ValidatedImageAsset['mimeType'] | null {
  if (asset.mimeType) {
    if (asset.mimeType === 'image/jpeg' || asset.mimeType === 'image/png' || asset.mimeType === 'image/webp') {
      return asset.mimeType;
    }
    return null;
  }
  const filenameOrUri = asset.fileName || asset.uri;
  const extension = filenameOrUri.split(/[?#]/, 1)[0].split('.').pop()?.toLowerCase();
  return extension ? extensions[extension] ?? null : null;
}

export function validateImageAsset(asset: ImagePickerAsset): ImageValidationResult {
  if (typeof asset.uri !== 'string' || asset.uri.trim().length === 0) {
    return { valid: false, message: 'This photo is no longer available. Select it again.' };
  }

  const mimeType = resolveMimeType(asset);
  if (!mimeType) {
    return { valid: false, message: 'Choose a JPEG, PNG, or WebP image.' };
  }

  if (asset.fileSize !== undefined) {
    if (!Number.isSafeInteger(asset.fileSize) || asset.fileSize <= 0) {
      return { valid: false, message: 'The selected image has invalid file size information.' };
    }
    if (asset.fileSize > maximumImageFileSizeBytes) {
      return { valid: false, message: 'Choose an image smaller than 10 MiB.' };
    }
  }

  if (asset.width <= 0 || asset.height <= 0 || !Number.isSafeInteger(asset.width) || !Number.isSafeInteger(asset.height)) {
    return { valid: false, message: 'The selected image has invalid dimensions.' };
  }
  if (asset.width * asset.height > maximumImagePixelCount) {
    return { valid: false, message: 'Choose an image with no more than 20 million pixels.' };
  }

  return {
    valid: true,
    image: {
      uri: asset.uri,
      fileName: safeFilename(asset, mimeType),
      mimeType,
      fileSizeBytes: asset.fileSize ?? null,
    },
  };
}
