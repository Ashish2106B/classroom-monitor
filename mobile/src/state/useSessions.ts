import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from './AuthProvider';
import { getSessions } from '../services/sessionsApi';
import { createSessionRepository } from '../services/sessionRepository';
import { sessionCache } from '../storage/sessionCache';
import { ApiError } from '../services/apiClient';
import type { TrainingSession } from '../types/domain';

type SessionsViewState = {
  sessions: TrainingSession[];
  source: 'none' | 'cache' | 'network';
  cachedAt: string | null;
  loading: boolean;
  refreshing: boolean;
  error: ApiError | null;
};

const initialState: SessionsViewState = {
  sessions: [],
  source: 'none',
  cachedAt: null,
  loading: true,
  refreshing: false,
  error: null,
};

const repository = createSessionRepository({
  api: {
    getSessions,
    getSession: async () => { throw new Error('Detail API is not used by the session list.'); },
  },
  cache: sessionCache,
});

export function useSessions(enabled = true) {
  const { state: authState, signOut } = useAuth();
  const [state, setState] = useState<SessionsViewState>(initialState);
  const stateRef = useRef(state);
  const inFlight = useRef<Promise<void> | null>(null);
  const active = useRef(true);
  const user = authState.status === 'authenticated' ? authState.user : null;
  const token = authState.status === 'authenticated' ? authState.token : null;
  const userId = user?.id ?? null;

  const updateState = useCallback((next: SessionsViewState) => {
    stateRef.current = next;
    if (active.current) setState(next);
  }, []);

  const refresh = useCallback((): Promise<void> => {
    if (inFlight.current) return inFlight.current;
    if (!enabled || !userId || !token) return Promise.resolve();

    const previous = stateRef.current;
    updateState({
      ...previous,
      loading: previous.source === 'none',
      refreshing: previous.source !== 'none',
      error: null,
    });

    const request = (async () => {
      const result = await repository.refreshList(userId, token, signOut);
      if (result.kind === 'fresh') {
        updateState({
          sessions: result.sessions,
          source: 'network',
          cachedAt: result.cachedAt,
          loading: false,
          refreshing: false,
          error: null,
        });
      } else if (result.kind === 'stale') {
        updateState({
          sessions: result.sessions,
          source: 'cache',
          cachedAt: result.cachedAt,
          loading: false,
          refreshing: false,
          error: result.error ?? null,
        });
      } else {
        updateState({
          sessions: [],
          source: 'none',
          cachedAt: null,
          loading: false,
          refreshing: false,
          error: result.error ?? null,
        });
      }
    })().catch(() => {
      updateState({
        ...stateRef.current,
        loading: false,
        refreshing: false,
        error: new ApiError('Could not load sessions. Please try again.', 'network'),
      });
    }).finally(() => {
      inFlight.current = null;
    });

    inFlight.current = request;
    return request;
  }, [enabled, signOut, token, updateState, userId]);

  useEffect(() => {
    active.current = true;
    if (!enabled || !userId || !token) {
      updateState(initialState);
      return () => { active.current = false; };
    }
    const authenticatedUserId = userId;
    updateState(initialState);
    let cancelled = false;
    async function loadCacheThenRefresh() {
      const cached = await sessionCache.readSessions(authenticatedUserId);
      if (cancelled) return;
      if (cached) {
        updateState({
          sessions: cached.sessions,
          source: 'cache',
          cachedAt: cached.cachedAt,
          loading: false,
          refreshing: true,
          error: null,
        });
      }
      if (!cancelled) await refresh();
    }
    void loadCacheThenRefresh();
    return () => {
      cancelled = true;
      active.current = false;
    };
  }, [enabled, refresh, token, updateState, userId]);

  return { ...state, refresh };
}
