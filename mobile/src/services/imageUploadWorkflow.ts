import { ApiError } from './apiClient';
import { validateImageAsset } from './imageValidation';
import type { ImagePickerAsset } from 'expo-image-picker';
import type { SessionImage } from '../types/domain';
import type { ImageUploadState } from '../types/imageUpload';
import type { ValidatedImageAsset } from './imageValidation';

type Dependencies = {
  upload: (token: string, sessionId: string, image: ValidatedImageAsset, onUnauthorized?: () => void | Promise<void>) => Promise<SessionImage>;
  onState: (state: ImageUploadState) => void;
  onUploaded?: () => void | Promise<void>;
};

export function imageUploadErrorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) {
    return 'The image could not be uploaded. Check your connection, or select the photo again if it is no longer available.';
  }
  if (error.status === 401) return 'Your sign-in expired. Sign in again before uploading.';
  if (error.status === 403) return 'Your account is not allowed to upload images to this session.';
  if (error.status === 404) return 'This session is no longer available. Refresh the session list and try again.';
  if (error.status === 413) return 'Choose an image smaller than 10 MiB.';
  if (error.status === 415) return 'The server does not support this image format. Choose a JPEG, PNG, or WebP image.';
  if (error.status === 422) return error.message;
  if (error.status === 400) return error.message;
  if (error.kind === 'network') {
    return 'Could not reach the server. Check your connection, or select the photo again if it is no longer available.';
  }
  if (error.status !== null && error.status >= 500) {
    return `The server received the upload but could not process it (HTTP ${error.status}). Try again later.`;
  }
  if (error.kind === 'configuration') return error.message;
  if (error.kind === 'invalid-response') return 'The server response could not be verified. Refresh the session images before retrying.';
  if (error.kind === 'http') return error.message;
  return 'The image could not be uploaded. Please try again.';
}

export function createImageUploadWorkflow({ upload, onState, onUploaded }: Dependencies) {
  let inFlight = false;

  async function submit(
    asset: ImagePickerAsset,
    sessionId: string,
    token: string,
    onUnauthorized?: () => void | Promise<void>,
  ): Promise<SessionImage | null> {
    if (inFlight) return null;
    inFlight = true;
    onState({ status: 'validating', message: null, image: null });

    const validation = validateImageAsset(asset);
    if (!validation.valid) {
      onState({ status: 'failed', message: validation.message, image: null });
      inFlight = false;
      return null;
    }

    onState({ status: 'uploading', message: null, image: null });
    try {
      const image = await upload(token, sessionId, validation.image, onUnauthorized);
      onState({ status: 'uploaded', message: null, image });
      try { await onUploaded?.(); } catch { /* The image is uploaded; list refresh can be retried separately. */ }
      return image;
    } catch (error) {
      onState({
        status: 'failed',
        message: imageUploadErrorMessage(error),
        diagnosticMessage: error instanceof ApiError ? error.diagnosticMessage : null,
        image: null,
      });
      return null;
    } finally {
      inFlight = false;
    }
  }

  return { submit };
}
