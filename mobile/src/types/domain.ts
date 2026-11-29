export type UserRole = 'ADMIN' | 'INSTITUTION_MANAGER' | 'MONITOR';

export type AuthenticatedUser = {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  institutionId: string | null;
};

export type LoginResponse = {
  success: true;
  message: string;
  token: string;
  data: AuthenticatedUser;
};

export type CurrentUserResponse = {
  success: true;
  message: string;
  data: AuthenticatedUser;
};

export type AuthState =
  | { status: 'initializing'; user: null; token: null; message: null }
  | { status: 'unauthenticated'; user: null; token: null; message: string | null }
  | { status: 'authenticated'; user: AuthenticatedUser; token: string; message: null };
