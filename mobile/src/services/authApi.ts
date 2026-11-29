import { apiRequest, ApiError } from './apiClient';
import type { AuthenticatedUser, CurrentUserResponse, LoginResponse, UserRole } from '../types/domain';

const userRoles = new Set<UserRole>(['ADMIN', 'INSTITUTION_MANAGER', 'MONITOR']);

function isAuthenticatedUser(value: unknown): value is AuthenticatedUser {
  if (!value || typeof value !== 'object') return false;
  const user = value as Record<string, unknown>;
  return typeof user.id === 'string'
    && typeof user.fullName === 'string'
    && typeof user.email === 'string'
    && typeof user.role === 'string'
    && userRoles.has(user.role as UserRole)
    && (typeof user.institutionId === 'string' || user.institutionId === null);
}

export async function login(email: string, password: string): Promise<LoginResponse> {
  const payload = await apiRequest<LoginResponse>('/auth/login', {
    method: 'POST',
    body: { email, password },
  });
  if (!payload?.success || typeof payload.token !== 'string' || !isAuthenticatedUser(payload.data)) {
    throw new ApiError('The server returned an unexpected sign-in response.', 'invalid-response');
  }
  return payload;
}

export async function getCurrentUser(
  token: string,
  onUnauthorized?: () => void | Promise<void>,
): Promise<AuthenticatedUser> {
  const payload = await apiRequest<CurrentUserResponse>('/auth/me', { token, onUnauthorized });
  if (!payload?.success || !isAuthenticatedUser(payload.data)) {
    throw new ApiError('The server returned an unexpected account response.', 'invalid-response');
  }
  return payload.data;
}
