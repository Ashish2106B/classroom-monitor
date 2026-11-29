import type { AuthState, AuthenticatedUser } from '../types/domain';

type RestoreDependencies = {
  readToken: () => Promise<string | null>;
  getUser: (token: string) => Promise<AuthenticatedUser>;
  clearToken: () => Promise<void>;
};

type SignInDependencies = {
  login: (email: string, password: string) => Promise<{ token: string; data: AuthenticatedUser }>;
  saveToken: (token: string) => Promise<void>;
};

function isUnauthorized(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'status' in error && error.status === 401;
}

function safeMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message.slice(0, 200);
  return 'Saved sign-in could not be verified. Please sign in again.';
}

export async function restoreAuthSession({ readToken, getUser, clearToken }: RestoreDependencies): Promise<AuthState> {
  let token: string | null;
  try {
    token = await readToken();
  } catch {
    try { await clearToken(); } catch { /* Keep the app usable if secure storage is unavailable. */ }
    return {
      status: 'unauthenticated',
      user: null,
      token: null,
      message: 'Saved sign-in details could not be accessed. Please sign in again.',
    };
  }

  if (!token || token.trim().length === 0) {
    if (token === '') {
      try { await clearToken(); } catch { /* An empty token is still treated as signed out. */ }
    }
    return { status: 'unauthenticated', user: null, token: null, message: null };
  }

  try {
    const user = await getUser(token);
    return { status: 'authenticated', user, token, message: null };
  } catch (error) {
    if (isUnauthorized(error)) {
      try { await clearToken(); } catch { /* Invalid credentials must not expose app screens. */ }
    }
    return { status: 'unauthenticated', user: null, token: null, message: safeMessage(error) };
  }
}

export async function createAuthenticatedState(
  email: string,
  password: string,
  { login, saveToken }: SignInDependencies,
): Promise<AuthState> {
  const result = await login(email, password);
  try {
    await saveToken(result.token);
  } catch {
    const error = new Error('Sign-in succeeded, but secure storage is unavailable on this device.');
    error.name = 'AuthStorageError';
    throw error;
  }
  return { status: 'authenticated', user: result.data, token: result.token, message: null };
}

export async function signOutAuthSession(
  clearToken: () => Promise<void>,
  transitionToSignedOut: () => void,
): Promise<void> {
  transitionToSignedOut();
  await clearToken();
}
