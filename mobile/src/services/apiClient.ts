export type ApiErrorKind = 'configuration' | 'network' | 'http' | 'unauthorized' | 'invalid-response';

export class ApiError extends Error {
  readonly status: number | null;
  readonly kind: ApiErrorKind;

  constructor(message: string, kind: ApiErrorKind, status: number | null = null) {
    super(message);
    this.name = 'ApiError';
    this.kind = kind;
    this.status = status;
  }
}

type ApiRequestOptions = {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  formData?: FormData;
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

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  if (!apiBaseUrl) {
    throw new ApiError(
      'The API address is not configured. Set EXPO_PUBLIC_API_URL and restart Expo.',
      'configuration',
    );
  }

  const headers: Record<string, string> = { Accept: 'application/json' };
  if (options.body !== undefined && options.formData !== undefined) {
    throw new ApiError('The request body is invalid.', 'configuration');
  }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json';
  if (options.token) headers.Authorization = `Bearer ${options.token}`;

  let response: Response;
  try {
    response = await fetch(`${apiBaseUrl}/${path.replace(/^\/+/, '')}`, {
      method: options.method ?? 'GET',
      headers,
      ...(options.formData !== undefined
        ? { body: options.formData }
        : options.body !== undefined
          ? { body: JSON.stringify(options.body) }
          : {}),
    });
  } catch {
    throw new ApiError(
      'Could not connect to the server. Check the API address and your network connection.',
      'network',
    );
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    // A non-JSON or empty response is reported using the status-based message below.
  }

  if (response.status === 401) {
    if (options.token) {
      try { await options.onUnauthorized?.(); } catch { /* State still returns to Login. */ }
      throw new ApiError('Your session has expired. Please sign in again.', 'unauthorized', 401);
    }
    throw new ApiError(getMessage(payload) ?? 'Invalid email or password.', 'unauthorized', 401);
  }

  if (!response.ok) {
    const isServerError = response.status >= 500;
    throw new ApiError(
      isServerError
        ? 'The server could not complete your request. Please try again.'
        : getMessage(payload) ?? 'The request could not be completed.',
      'http',
      response.status,
    );
  }

  return payload as T;
}
