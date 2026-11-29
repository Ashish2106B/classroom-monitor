import { AppState } from 'react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useIsFocused } from '@react-navigation/native';
import { useAuth } from './AuthProvider';
import { ApiError } from '../services/apiClient';
import { getSessionAnalyses, requestSessionAnalyses } from '../services/analysesApi';
import { createAnalysisPoller } from '../services/analysisPolling';
import { createAnalysisRequestGate } from '../services/analysisRequestGate';
import { notifyAnalysisTransition } from '../services/notifications';
import type { SessionAnalysis } from '../types/domain';

type AnalysisState = {
  analyses: SessionAnalysis[];
  loading: boolean;
  refreshing: boolean;
  submitting: boolean;
  error: ApiError | null;
  requestError: ApiError | null;
};

const initialState: AnalysisState = {
  analyses: [], loading: true, refreshing: false, submitting: false, error: null, requestError: null,
};

function mergeAnalyses(current: SessionAnalysis[], incoming: SessionAnalysis[]): SessionAnalysis[] {
  const byId = new Map(current.map((analysis) => [analysis.id, analysis]));
  for (const analysis of incoming) byId.set(analysis.id, analysis);
  return [...byId.values()].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export function useSessionAnalyses(sessionId: string) {
  const { state: authState, signOut } = useAuth();
  const isFocused = useIsFocused();
  const [state, setState] = useState<AnalysisState>(initialState);
  const inFlight = useRef<Promise<void> | null>(null);
  const requestGate = useRef(createAnalysisRequestGate());
  const active = useRef(true);
  const focusedRef = useRef(isFocused);
  const observedStatuses = useRef(new Map<string, SessionAnalysis['status']>());
  focusedRef.current = isFocused;
  const token = authState.status === 'authenticated' ? authState.token : null;
  const hasActiveAnalysis = state.analyses.some((analysis) => analysis.status === 'PENDING' || analysis.status === 'PROCESSING');

  const refresh = useCallback((): Promise<void> => {
    if (inFlight.current) return inFlight.current;
    if (!token) return Promise.resolve();
    setState((previous) => ({ ...previous, loading: previous.analyses.length === 0, refreshing: previous.analyses.length > 0, error: null }));

    const request = getSessionAnalyses(token, sessionId, signOut)
      .then((analyses) => {
        const nextStatuses = new Map<string, SessionAnalysis['status']>();
        for (const analysis of analyses) {
          const previousStatus = observedStatuses.current.get(analysis.id);
          const wasActive = previousStatus === 'PENDING' || previousStatus === 'PROCESSING';
          if (wasActive && (analysis.status === 'COMPLETED' || analysis.status === 'FAILED')) {
            void notifyAnalysisTransition({
              sessionId,
              analysisId: analysis.id,
              status: analysis.status,
              isViewingSession: focusedRef.current && AppState.currentState === 'active',
            });
          }
          nextStatuses.set(analysis.id, analysis.status);
        }
        observedStatuses.current = nextStatuses;
        if (active.current) setState((previous) => ({ ...previous, analyses, loading: false, refreshing: false, error: null }));
      })
      .catch((cause: unknown) => {
        if (!active.current) return;
        const error = cause instanceof ApiError ? cause : new ApiError('Analysis status could not be loaded.', 'network');
        const mustClear = error.status === 401 || error.status === 403 || error.status === 404;
        setState((previous) => ({
          ...previous,
          ...(mustClear ? { analyses: [] } : {}),
          loading: false,
          refreshing: false,
          error,
        }));
      })
      .finally(() => { inFlight.current = null; });
    inFlight.current = request;
    return request;
  }, [sessionId, signOut, token]);

  const refreshAfterRequest = useCallback(async () => {
    if (inFlight.current) await inFlight.current;
    await refresh();
  }, [refresh]);

  const requestAnalysis = useCallback(async (imageIds?: string[]): Promise<boolean> => {
    if (!token) return false;
    return requestGate.current.run(async () => {
      setState((previous) => ({ ...previous, submitting: true, requestError: null }));
      try {
        const created = await requestSessionAnalyses(token, sessionId, imageIds, signOut);
        for (const analysis of created) observedStatuses.current.set(analysis.id, analysis.status);
        if (active.current) {
          setState((previous) => ({ ...previous, analyses: mergeAnalyses(previous.analyses, created), requestError: null }));
        }
        await refreshAfterRequest();
        return true;
      } catch (cause) {
        if (active.current) {
          const error = cause instanceof ApiError ? cause : new ApiError('Analysis could not be requested.', 'network');
          setState((previous) => ({ ...previous, requestError: error }));
        }
        return false;
      } finally {
        if (active.current) setState((previous) => ({ ...previous, submitting: false }));
      }
    });
  }, [refreshAfterRequest, sessionId, signOut, token]);

  useEffect(() => {
    active.current = true;
    setState(initialState);
    if (token) void refresh();
    return () => { active.current = false; };
  }, [refresh, token]);

  useEffect(() => {
    if (isFocused && token) void refresh();
  }, [isFocused, refresh, token]);

  const poller = useMemo(() => createAnalysisPoller({ poll: () => { void refresh(); } }), [refresh]);
  useEffect(() => {
    const isForeground = AppState.currentState === 'active';
    poller.setEnabled(hasActiveAnalysis && isForeground && isFocused);
    const subscription = AppState.addEventListener('change', (nextState) => {
      const foreground = nextState === 'active';
      poller.setEnabled(hasActiveAnalysis && foreground && isFocused);
      if (foreground && hasActiveAnalysis && isFocused) void refresh();
    });
    return () => {
      subscription.remove();
      poller.dispose();
    };
  }, [hasActiveAnalysis, isFocused, poller, refresh]);

  return { ...state, refresh, requestAnalysis };
}
