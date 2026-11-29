import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ApiError } from '../services/apiClient';
import { getCurrentUser, login } from '../services/authApi';
import { singleFlight } from '../services/singleFlight';
import { createAuthenticatedState, restoreAuthSession, signOutAuthSession } from './authSession';
import { clearAccessToken, getAccessToken, saveAccessToken } from '../storage/authStorage';
import type { AuthState } from '../types/domain';

type AuthContextValue = {
  state: AuthState;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const initialState: AuthState = { status: 'initializing', user: null, token: null, message: null };
const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: React.PropsWithChildren) {
  const [state, setState] = useState<AuthState>(initialState);

  useEffect(() => {
    let active = true;
    const publish = (next: AuthState) => { if (active) setState(next); };

    async function restoreSession() {
      const restored = await restoreAuthSession({
        readToken: getAccessToken,
        getUser: getCurrentUser,
        clearToken: clearAccessToken,
      });
      publish(restored);
    }

    void restoreSession();
    return () => { active = false; };
  }, []);

  const signIn = useMemo(() => singleFlight(async (email: string, password: string) => {
      const nextState = await createAuthenticatedState(email, password, {
        login,
        saveToken: saveAccessToken,
      });
      setState(nextState);
    }), []);

  const signOut = useCallback(async () => {
    try {
      await signOutAuthSession(clearAccessToken, () => {
        // Remove authenticated screens immediately, even if the OS secure store reports an error.
        setState({ status: 'unauthenticated', user: null, token: null, message: null });
      });
    } catch {
      throw new ApiError('You are signed out, but this device could not clear saved sign-in data.', 'configuration');
    }
  }, []);

  const value = useMemo(() => ({ state, signIn, signOut }), [state, signIn, signOut]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const value = useContext(AuthContext);
  if (!value) throw new Error('useAuth must be used inside AuthProvider.');
  return value;
}
