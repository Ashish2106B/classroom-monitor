import type { ApiError } from './apiClient';
import type { SessionAnalysis } from '../types/domain';

export type AnalysisPresentation = 'loading' | 'unavailable' | 'empty' | 'stale' | 'current';

export function getAnalysisPresentationState(input: {
  loading: boolean;
  analyses: SessionAnalysis[];
  error: ApiError | null;
}): AnalysisPresentation {
  if (input.loading) return 'loading';
  if (input.error && input.analyses.length > 0 && input.error.status !== 401 && input.error.status !== 403 && input.error.status !== 404) {
    return 'stale';
  }
  if (input.error) return 'unavailable';
  return input.analyses.length > 0 ? 'current' : 'empty';
}
