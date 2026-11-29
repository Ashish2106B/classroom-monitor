import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../services/apiClient';
import { getSession } from '../services/sessionsApi';
import { createSessionRepository } from '../services/sessionRepository';
import { sessionCache } from '../storage/sessionCache';
import { useAuth } from './AuthProvider';
import type { TrainingSession } from '../types/domain';

type DetailViewState = {
  session: TrainingSession | null;
  source: 'none' | 'cache' | 'network';
  cachedAt: string | null;
  loading: boolean;
  refreshing: boolean;
  error: ApiError | null;
  notFound: boolean;
};

const initialState: DetailViewState = {
  session: null,
  source: 'none',
  cachedAt: null,
  loading: true,
  refreshing: false,
  error: null,
  notFound: false,
};

const repository = createSessionRepository({
  api: {
    getSessions: async () => { throw new Error('List API is not used by the session detail screen.'); },
    getSession,
  },
  cache: sessionCache,
});

export function useSessionDetail(sessionId: string) {
  const { state: authState, signOut } = useAuth();
  const [state, setState] = useState<DetailViewState>(initialState);
  const stateRef = useRef(state);
  const inFlight = useRef<Promise<void> | null>(null);
  const active = useRef(true);
  const user = authState.status === 'authenticated' ? authState.user : null;
  const token = authState.status === 'authenticated' ? authState.token : null;
  const userId = user?.id ?? null;

  const updateState = useCallback((next: DetailViewState) => {
    stateRef.current = next;
    if (active.current) setState(next);
  }, []);

  const refresh = useCallback((): Promise<void> => {
    if (inFlight.current) return inFlight.current;
    if (!userId || !token) return Promise.resolve();

    const previous = stateRef.current;
    updateState({
      ...previous,
      loading: previous.source === 'none',
      refreshing: previous.source !== 'none',
      error: null,
      notFound: false,
    });

    const request = (async () => {
      const result = await repository.fetchDetail(userId, token, sessionId, signOut);
      if (result.kind === 'fresh') {
        updateState({
          session: result.session,
          source: 'network',
          cachedAt: result.cachedAt,
          loading: false,
          refreshing: false,
          error: null,
          notFound: false,
        });
      } else if (result.kind === 'stale') {
        updateState({
          session: result.session,
          source: 'cache',
          cachedAt: result.cachedAt,
          loading: false,
          refreshing: false,
          error: result.error ?? null,
          notFound: false,
        });
      } else {
        updateState({
          session: null,
          source: 'none',
          cachedAt: null,
          loading: false,
          refreshing: false,
          error: result.error ?? null,
          notFound: result.kind === 'not-found',
        });
      }
    })().catch(() => {
      updateState({
        ...stateRef.current,
        loading: false,
        refreshing: false,
        error: new ApiError('Could not load session details. Please try again.', 'network'),
      });
    }).finally(() => {
      inFlight.current = null;
    });

    inFlight.current = request;
    return request;
  }, [sessionId, signOut, token, updateState, userId]);

  useEffect(() => {
    active.current = true;
    if (!userId || !token) return () => { active.current = false; };
    const authenticatedUserId = userId;
    updateState(initialState);
    let cancelled = false;
    async function loadCacheThenFetch() {
      const cached = await sessionCache.readSession(authenticatedUserId, sessionId);
      if (cancelled) return;
      if (cached) {
        updateState({
          session: cached.session,
          source: 'cache',
          cachedAt: cached.cachedAt,
          loading: false,
          refreshing: true,
          error: null,
          notFound: false,
        });
      }
      if (!cancelled) await refresh();
    }
    void loadCacheThenFetch();
    return () => {
      cancelled = true;
      active.current = false;
    };
  }, [refresh, sessionId, token, updateState, userId]);

  return { ...state, refresh };
}
