import type { AuthenticatedUser } from '../types/domain';

export function canUploadSessionImages(user: AuthenticatedUser | null): boolean {
  return user?.role === 'ADMIN'
    || (user?.role === 'INSTITUTION_MANAGER' && user.institutionId !== null);
}
