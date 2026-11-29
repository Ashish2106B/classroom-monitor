export type ApiErrorKind = 'configuration' | 'network' | 'http' | 'unauthorized' | 'invalid-response';

export class ApiError extends Error {
  readonly status: number | null;
  readonly kind: ApiErrorKind;
  readonly diagnosticMessage: string | null;
  readonly diagnosticStage: string | null;

  constructor(
    message: string,
    kind: ApiErrorKind,
    status: number | null = null,
    diagnosticMessage: string | null = null,
    diagnosticStage: string | null = null,
  ) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
    this.diagnosticMessage = diagnosticMessage;
    this.diagnosticStage = diagnosticStage;
  }
}

type ApiRequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string;
  onUnauthorized?: () => void | Promise<void>;
};

const apiBaseUrl = (process.env.EXPO_PUBLIC_API_URL ?? '').trim().replace(/\/+$/, '');

export function getApiBaseUrl(): string {
  return apiBaseUrl;
}

function getMessage(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object' || !('message' in payload)) return null;
  const { message } = payload;
  return typeof message === 'string' && message.trim().length > 0
    ? message.trim().slice(0, 200)
    : null;
}

async function finishApiResponse<T>(
  status: number,
  ok: boolean,
  payload: unknown,
  token?: string,
  onUnauthorized?: () => void | Promise<void>,
): Promise<T> {
  if (status === 401) {
    if (token) {
      try { await onUnauthorized?.(); } catch { /* State still returns to Login. */ }
      throw new ApiError('Your session has expired. Please sign in again.', 'unauthorized', 401);
    }
    throw new ApiError(getMessage(payload) ?? 'Invalid email or password.', 'unauthorized', 401);
  }

  if (!ok) {
    const isServerError = status >= 500;
    throw new ApiError(
      isServerError
        ? 'The server could not complete your request. Please try again.'
        : getMessage(payload) ?? 'The request could not be completed.',
      'http',
      status,
    );
  }

  return payload as T;
}

export function safeTransportDiagnostic(error: unknown): string {
  const value = error && typeof error === 'object' ? error as { name?: unknown; message?: unknown } : {};
  const name = typeof value.name === 'string' && /^[A-Za-z][A-Za-z0-9]*$/.test(value.name)
    ? value.name.slice(0, 40)
    : 'TransportError';
  const rawMessage = typeof value.message === 'string' ? value.message : 'The native request failed without details.';
  const message = rawMessage
    .replace(/\bBearer\s+[^\s,;]+/gi, 'Bearer [redacted]')
    .replace(/\b(authorization|access[_-]?token|password)\b\s*[:=]\s*[^\s,;]+/gi, '$1=[redacted]')
    .replace(/\b(?:file|content|ph):\/\/[^\s"'<>]+/gi, '[local-media-uri]')
    .replace(/\bdata:[^,\s]+,[A-Za-z0-9+/=_-]*/gi, '[image-data]')
    .replace(/(?:\/data\/|\/storage\/|\/Users\/|\/private\/|\/tmp\/)[^\s"'<>]*/g, '[local-path]')
    .replace(/https?:\/\/[^\s"'<>]+/gi, '[url]')
    .replace(/[\r\n\t]+/g, ' ')
    .slice(0, 180);
  return `${name}: ${message}`;
}

function previewError(
  message: string,
  kind: ApiErrorKind,
  status: number | null,
  stage: string,
  diagnostic: string,
): ApiError {
  return new ApiError(message, kind, status, safeTransportDiagnostic(new Error(diagnostic)), stage);
}

export function normalizeImageDataUri(value: unknown, expectedMimeType: string): string | null {
  if (typeof value !== 'string') return null;
  const match = /^data:([^;,]*);base64,([A-Za-z0-9+/]+={0,2})$/i.exec(value);
  if (!match) return null;
  const sourceMimeType = match[1].toLowerCase();
  if (sourceMimeType && sourceMimeType !== expectedMimeType && sourceMimeType !== 'application/octet-stream') return null;
  return `data:${expectedMimeType};base64,${match[2]}`;
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  if (!apiBaseUrl) {
    throw new ApiError(
      'The API address is not configured. Set EXPO_PUBLIC_API_URL and restart Expo.',
      'configuration',
    );
  }

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}/${path.replace(/^\/+/, '')}`, {
      method: options.method ?? 'GET',
      headers,
      ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    });
  } catch (error) {
    throw new ApiError(
      'Could not connect to the server. Check the API address and your network connection.',
      'network',
      null,
      safeTransportDiagnostic(error),
    );
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    // A non-JSON or empty response is reported using the status-based message below.
  }

  return finishApiResponse<T>(response.status, response.ok, payload, options.token, options.onUnauthorized);
}

export function apiMultipartUploadRequest<T>(
  path: string,
  formData: FormData,
  options: Pick<ApiRequestOptions, 'token' | 'onUnauthorized'> = {},
): Promise<T> {
  if (!apiBaseUrl) {
    return Promise.reject(new ApiError(
      'The API address is not configured. Set EXPO_PUBLIC_API_URL and restart Expo.',
      'configuration',
    ));
  }

  return new Promise<T>((resolve, reject) => {
    const request = new XMLHttpRequest();
    const url = `${apiBaseUrl}/${path.replace(/^\/+/, '')}`;
    try {
      request.open('POST', url, true);
      request.setRequestHeader('Accept', 'application/json');
      if (options.token) request.setRequestHeader('Authorization', `Bearer ${options.token}`);

      request.onload = () => {
        let payload: unknown = null;
        try { payload = request.responseText ? JSON.parse(request.responseText) : null; } catch { /* Status handling below remains safe. */ }
        void finishApiResponse<T>(request.status, request.status >= 200 && request.status < 300, payload, options.token, options.onUnauthorized)
          .then(resolve, reject);
      };
      request.onerror = () => reject(new ApiError(
        'Could not connect to the server. Check the API address and your network connection.',
        'network',
        null,
        safeTransportDiagnostic(new Error('XMLHttpRequest network error')),
      ));
      request.ontimeout = () => reject(new ApiError(
        'The image upload timed out. Check your connection and try again.',
        'network',
        null,
        'XMLHttpRequest timeout',
      ));
      request.onabort = () => reject(new ApiError(
        'The image upload was interrupted. Try again.',
        'network',
        null,
        'XMLHttpRequest aborted',
      ));

      // React Native's XHR transport supports { uri, name, type } file parts. Expo SDK 58's
      // patched fetch converts FormData itself and rejects this React Native-specific part.
      // Do not set Content-Type: XHR must generate the multipart boundary.
      request.send(formData);
    } catch (error) {
      reject(new ApiError(
        'The image upload could not be started. Select the image again and retry.',
        'network',
        null,
        safeTransportDiagnostic(error),
      ));
    }
  });
}

export function apiImageDataRequest(
  path: string,
  expectedMimeType: string,
  options: Pick<ApiRequestOptions, 'token' | 'onUnauthorized'> = {},
): Promise<string> {
  if (!apiBaseUrl) {
    return Promise.reject(new ApiError(
      'The API address is not configured. Set EXPO_PUBLIC_API_URL and restart Expo.',
      'configuration',
    ));
  }

  return new Promise<string>((resolve, reject) => {
    const request = new XMLHttpRequest();
    let stage = 'request-setup';
    try {
      request.open('GET', `${apiBaseUrl}/${path.replace(/^\/+/, '')}`, true);
      request.responseType = 'blob';
      request.setRequestHeader('Accept', expectedMimeType);
      if (options.token) request.setRequestHeader('Authorization', `Bearer ${options.token}`);
      stage = 'http-request';
      request.onload = () => {
        if (request.status < 200 || request.status >= 300) {
          void finishApiResponse<never>(request.status, false, null, options.token, options.onUnauthorized).then(resolve, (error: unknown) => {
            reject(error instanceof ApiError
              ? new ApiError(error.message, error.kind, request.status, `HTTP ${request.status}`, 'http-response')
              : previewError('Could not retrieve this image.', 'http', request.status, 'http-response', `HTTP ${request.status}`));
          });
          return;
        }
        stage = 'response-validation';
        const blob = request.response as Blob | null;
        const responseType = request.getResponseHeader('Content-Type')?.split(';', 1)[0].trim().toLowerCase();
        let validationFailure = '';
        if (!blob) validationFailure = 'missing blob response';
        else if (blob.size <= 0) validationFailure = 'empty image response';
        else if (blob.size > 10 * 1024 * 1024) validationFailure = 'image response exceeds 10 MiB';
        else if (responseType !== expectedMimeType) validationFailure = `Content-Type mismatch: ${responseType || 'missing'}`;
        // Android's React Native FileReader emits application/octet-stream when its
        // Blob metadata has no type, even when the HTTP Content-Type is authoritative.
        if (validationFailure) {
          reject(previewError('The server returned an invalid image preview.', 'invalid-response', request.status, stage, validationFailure));
          return;
        }

        stage = 'response-decode';
        const reader = new FileReader();
        reader.onload = () => {
          const dataUri = normalizeImageDataUri(reader.result, expectedMimeType);
          if (!dataUri) {
            reject(previewError('The image preview could not be decoded.', 'invalid-response', request.status, 'data-uri-construction', 'FileReader returned an unexpected data URI'));
            return;
          }
          resolve(dataUri);
        };
        reader.onerror = () => reject(previewError(
          'The image preview could not be decoded.',
          'invalid-response',
          request.status,
          stage,
          reader.error?.message ?? 'FileReader failed',
        ));
        reader.readAsDataURL(blob as Blob);
      };
      request.onerror = () => reject(previewError(
        'Could not load this private image. Check your connection and try again.',
        'network',
        null,
        stage,
        'XMLHttpRequest network error',
      ));
      request.ontimeout = () => reject(previewError('The image preview timed out. Try again.', 'network', request.status || null, stage, 'XMLHttpRequest timeout'));
      request.onabort = () => reject(previewError('The image preview was interrupted. Try again.', 'network', request.status || null, stage, 'XMLHttpRequest aborted'));
      request.send();
    } catch (error) {
      reject(previewError(
        'The image preview could not be started. Try again.',
        'network',
        null,
        stage,
        error instanceof Error ? error.message : 'Request setup failed',
      ));
    }
  });
}
