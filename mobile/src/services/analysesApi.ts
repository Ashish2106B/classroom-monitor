import { ApiError, apiRequest } from './apiClient';
import { isSessionAnalysis } from '../types/domain';
import type { SessionAnalysis } from '../types/domain';

type AnalysisListResponse = { success: true; message: string; data: SessionAnalysis[] };
type AnalysisResponse = { success: true; message: string; data: SessionAnalysis };

function invalidResponse(): ApiError {
  return new ApiError('The server returned unexpected analysis data.', 'invalid-response');
}

function validList(payload: AnalysisListResponse, sessionId: string): boolean {
  return payload?.success === true
    && Array.isArray(payload.data)
    && payload.data.every((analysis) => isSessionAnalysis(analysis) && analysis.image.sessionId === sessionId);
}

export async function getSessionAnalyses(
  token: string,
  sessionId: string,
  onUnauthorized?: () => void | Promise<void>,
): Promise<SessionAnalysis[]> {
  const payload = await apiRequest<AnalysisListResponse>(`/sessions/${encodeURIComponent(sessionId)}/analyses`, {
    token,
    onUnauthorized,
  });
  if (!validList(payload, sessionId)) throw invalidResponse();
  return payload.data;
}

export async function getAnalysis(
  token: string,
  analysisId: string,
  onUnauthorized?: () => void | Promise<void>,
): Promise<SessionAnalysis> {
  const payload = await apiRequest<AnalysisResponse>(`/analyses/${encodeURIComponent(analysisId)}`, {
    token,
    onUnauthorized,
  });
  if (!payload?.success || !isSessionAnalysis(payload.data)) throw invalidResponse();
  return payload.data;
}

export async function requestSessionAnalyses(
  token: string,
  sessionId: string,
  imageIds?: string[],
  onUnauthorized?: () => void | Promise<void>,
): Promise<SessionAnalysis[]> {
  const payload = await apiRequest<AnalysisListResponse>(`/sessions/${encodeURIComponent(sessionId)}/analyses`, {
    method: 'POST',
    body: imageIds ? { imageIds } : {},
    token,
    onUnauthorized,
  });
  if (!validList(payload, sessionId)) throw invalidResponse();
  return payload.data;
}
