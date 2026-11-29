import { ApiError, apiImageDataRequest, apiMultipartUploadRequest, apiRequest, getApiBaseUrl, safeTransportDiagnostic } from './apiClient';
import { isSessionImage } from '../types/domain';
import type { SessionImage } from '../types/domain';
import type { ValidatedImageAsset } from './imageValidation';

type ImageListResponse = { success: true; message: string; data: SessionImage[] };
type ImageResponse = { success: true; message: string; data: SessionImage };

function invalidResponse(): ApiError {
  return new ApiError('The server returned unexpected image data.', 'invalid-response');
}

export async function getSessionImages(
  token: string,
  sessionId: string,
  onUnauthorized?: () => void | Promise<void>,
): Promise<SessionImage[]> {
  const payload = await apiRequest<ImageListResponse>(`/sessions/${encodeURIComponent(sessionId)}/images`, {
    token,
    onUnauthorized,
  });
  if (!payload?.success || !Array.isArray(payload.data)
    || !payload.data.every((image) => isSessionImage(image) && image.sessionId === sessionId)) {
    throw invalidResponse();
  }
  return payload.data;
}

export async function uploadSessionImage(
  token: string,
  sessionId: string,
  image: ValidatedImageAsset,
  onUnauthorized?: () => void | Promise<void>,
): Promise<SessionImage> {
  if (!image.uri) throw new ApiError('This photo is no longer available. Select it again.', 'configuration');
  const formData = new FormData();
  formData.append('image', {
    uri: image.uri,
    name: image.fileName,
    type: image.mimeType,
  } as unknown as Blob);

  const payload = await apiMultipartUploadRequest<ImageResponse>(`/sessions/${encodeURIComponent(sessionId)}/images`, formData, {
    token,
    onUnauthorized,
  });
  if (!payload?.success || !isSessionImage(payload.data) || payload.data.sessionId !== sessionId) {
    throw invalidResponse();
  }
  return payload.data;
}

export function getImageFileUrl(imageId: string): string {
  const baseUrl = getApiBaseUrl();
  if (!baseUrl) throw new ApiError('The API address is not configured.', 'configuration');
  return `${baseUrl}/images/${encodeURIComponent(imageId)}/file`;
}

export function getSessionImagePreview(
  token: string,
  image: Pick<SessionImage, 'id' | 'mimeType'>,
  onUnauthorized?: () => void | Promise<void>,
): Promise<string> {
  return apiImageDataRequest(`/images/${encodeURIComponent(image.id)}/file`, image.mimeType, {
    token,
    onUnauthorized,
  });
}

export function createImageRenderError(nativeError: string): ApiError {
  return new ApiError(
    'The downloaded image could not be displayed.',
    'invalid-response',
    200,
    safeTransportDiagnostic(new Error(nativeError || 'React Native Image failed to render the data URI')),
    'native-image-render',
  );
}
