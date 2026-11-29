import { useCallback, useEffect, useState } from 'react';
import { ApiError } from '../services/apiClient';
import { getClassrooms, type ClassroomSummary } from '../services/classroomsApi';
import { useAuth } from './AuthProvider';

type ClassroomState = {
  classrooms: ClassroomSummary[];
  loading: boolean;
  error: ApiError | null;
};

const initialState: ClassroomState = { classrooms: [], loading: true, error: null };

export function useClassrooms(enabled = true) {
  const { state: authState, signOut } = useAuth();
  const [state, setState] = useState<ClassroomState>(initialState);
  const [retryKey, setRetryKey] = useState(0);
  const userId = authState.status === 'authenticated' ? authState.user.id : null;
  const token = authState.status === 'authenticated' ? authState.token : null;

  useEffect(() => {
    if (!enabled || !userId || !token) {
      setState({ classrooms: [], loading: false, error: null });
      return undefined;
    }

    let cancelled = false;
    setState((previous) => ({ ...previous, loading: previous.classrooms.length === 0, error: null }));
    void getClassrooms(token, signOut).then((classrooms) => {
      if (!cancelled) setState({ classrooms, loading: false, error: null });
    }).catch((cause: unknown) => {
      if (!cancelled) {
        setState((previous) => ({
          ...previous,
          loading: false,
          error: cause instanceof ApiError ? cause : new ApiError('Classroom totals could not be loaded.', 'network'),
        }));
      }
    });

    return () => { cancelled = true; };
  }, [enabled, retryKey, signOut, token, userId]);

  const refresh = useCallback(() => setRetryKey((value) => value + 1), []);
  return { ...state, refresh };
}
