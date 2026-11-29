import type { ApiError } from './apiClient';
import type { SessionAnalysis } from '../types/domain';

export type AnalysisPresentation = 'loading' | 'unavailable' | 'empty' | 'stale' | 'current';
export const processorUnavailableMessage = 'No computer-vision processor is configured. No analysis results were generated.';
export const processorUnavailableNotice = 'Computer-vision analysis is not configured yet. Analysis will become available when a computer-vision processor is configured.';

export function isProcessorUnavailableError(status: number | null, message: string | null | undefined): boolean {
  if (message === processorUnavailableMessage) return true;
  return status === 404 && message?.trim().toLowerCase() === 'route not found';
}

export function isProcessorUnavailableAnalysis(analysis: SessionAnalysis): boolean {
  return analysis.status === 'FAILED' && isProcessorUnavailableError(null, analysis.errorMessage);
}

export function hasProcessorUnavailableState(input: {
  analyses: SessionAnalysis[];
  error: ApiError | null;
  requestError: ApiError | null;
}): boolean {
  return isProcessorUnavailableError(input.error?.status ?? null, input.error?.message)
    || isProcessorUnavailableError(input.requestError?.status ?? null, input.requestError?.message)
    || input.analyses.some(isProcessorUnavailableAnalysis);
}

export function getAnalysisActionVisibility(input: {
  canRequest: boolean;
  processorUnavailable: boolean;
  error: ApiError | null;
  requestError: ApiError | null;
}) {
  const blockedStatus = [403, 404].includes(input.error?.status ?? -1)
    || [403, 404].includes(input.requestError?.status ?? -1);
  return {
    showRequest: input.canRequest && !input.processorUnavailable && !blockedStatus,
    showAnalysisRetry: input.canRequest && !input.processorUnavailable && !blockedStatus,
    showStatusRetry: Boolean(input.error)
      && ![401, 403, 404].includes(input.error?.status ?? -1)
      && !input.processorUnavailable,
  };
}

export function getAnalysisErrorMessage(status: number | null, kind: string, message: string): string {
  if (isProcessorUnavailableError(status, message)) return processorUnavailableNotice;
  if (status === 401) return 'Your sign-in expired. Sign in again to continue.';
  if (status === 403) return 'Your account does not have access to session analysis.';
  if (status === 404) return 'This session or analysis is no longer available.';
  if (status === 422) return 'Upload at least one session image before requesting analysis.';
  if (kind === 'network') return 'Could not reach the server. Check your connection and try again.';
  return message || 'Analysis could not be completed. Please try again.';
}

export function getAnalysisStatusMessage(message: string | null): string {
  return isProcessorUnavailableError(null, message)
    ? processorUnavailableNotice
    : message ?? 'Analysis failed. Please retry or request human review.';
}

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
