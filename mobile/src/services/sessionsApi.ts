import { apiRequest, ApiError } from './apiClient';
import { isTrainingSession } from '../types/domain';
import type { TrainingSession } from '../types/domain';

type SessionResponse = {
  success: true;
  message: string;
  data: TrainingSession;
};

type SessionListResponse = {
  success: true;
  message: string;
  data: TrainingSession[];
};

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function invalidResponse(): ApiError {
  return new ApiError('The server returned unexpected session data.', 'invalid-response');
}

export async function getSessions(token: string, onUnauthorized?: () => void | Promise<void>): Promise<TrainingSession[]> {
  const payload = await apiRequest<SessionListResponse>('/sessions', { token, onUnauthorized });
  if (!payload?.success || !Array.isArray(payload.data) || !payload.data.every(isTrainingSession)) {
    throw invalidResponse();
  }
  return payload.data;
}

export async function getSession(
  token: string,
  sessionId: string,
  onUnauthorized?: () => void | Promise<void>,
): Promise<TrainingSession> {
  if (!uuidPattern.test(sessionId)) {
    throw new ApiError('Session ID must be a valid UUID.', 'http', 400);
  }
  const payload = await apiRequest<SessionResponse>(`/sessions/${encodeURIComponent(sessionId)}`, {
    token,
    onUnauthorized,
  });
  if (!payload?.success || !isTrainingSession(payload.data)) throw invalidResponse();
  return payload.data;
}
