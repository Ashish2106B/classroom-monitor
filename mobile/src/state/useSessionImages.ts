import { useCallback, useEffect, useRef, useState } from 'react';
import { useAuth } from './AuthProvider';
import { ApiError } from '../services/apiClient';
import { getSessionImages } from '../services/imagesApi';
import type { SessionImage } from '../types/domain';

type SessionImagesState = {
  images: SessionImage[];
  loading: boolean;
  refreshing: boolean;
  error: ApiError | null;
};

const initialState: SessionImagesState = { images: [], loading: true, refreshing: false, error: null };

export function useSessionImages(sessionId: string, enabled = true) {
  const { state: authState, signOut } = useAuth();
  const [state, setState] = useState(initialState);
  const inFlight = useRef<Promise<void> | null>(null);
  const active = useRef(true);
  const token = authState.status === 'authenticated' ? authState.token : null;

  const refresh = useCallback((): Promise<void> => {
    if (inFlight.current) return inFlight.current;
    if (!token) return Promise.resolve();
    setState((previous) => ({
      ...previous,
      loading: previous.images.length === 0,
      refreshing: previous.images.length > 0,
      error: null,
    }));

    const request = getSessionImages(token, sessionId, signOut)
      .then((images) => {
        if (active.current) setState({ images, loading: false, refreshing: false, error: null });
      })
      .catch((error: unknown) => {
        if (!active.current) return;
        const safeError = error instanceof ApiError
          ? error
          : new ApiError('Images could not be loaded. Please try again.', 'network');
        setState((previous) => ({ ...previous, loading: false, refreshing: false, error: safeError }));
      })
      .finally(() => { inFlight.current = null; });
    inFlight.current = request;
    return request;
  }, [sessionId, signOut, token]);

  useEffect(() => {
    active.current = true;
    if (!token || !enabled) return () => { active.current = false; };
    void refresh();
    return () => { active.current = false; };
  }, [enabled, refresh, token]);

  const refreshAfterUpload = useCallback(async () => {
    // If the initial list request overlaps with upload, wait for it and issue a
    // second request so the uploaded record is guaranteed to be included.
    if (inFlight.current) await inFlight.current;
    await refresh();
  }, [refresh]);

  return { ...state, refresh, refreshAfterUpload };
}
