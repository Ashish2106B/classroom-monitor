import { ApiError } from './apiClient';
import type { SessionCacheSnapshot } from '../storage/sessionCacheCore';
import type { TrainingSession } from '../types/domain';

type SessionApi = {
  getSessions: (token: string, onUnauthorized?: () => void | Promise<void>) => Promise<TrainingSession[]>;
  getSession: (token: string, id: string, onUnauthorized?: () => void | Promise<void>) => Promise<TrainingSession>;
};

type SessionCache = {
  readSessions: (userId: string) => Promise<SessionCacheSnapshot | null>;
  writeSessions: (userId: string, sessions: TrainingSession[]) => Promise<boolean>;
  readSession: (userId: string, id: string) => Promise<(SessionCacheSnapshot & { session: TrainingSession }) | null>;
  writeSession: (userId: string, session: TrainingSession) => Promise<boolean>;
  removeSession: (userId: string, id: string) => Promise<void>;
  clearUser: (userId: string) => Promise<void>;
};

type RepositoryDependencies = {
  api: SessionApi;
  cache: SessionCache;
  now?: () => Date;
};

export type SessionListResult =
  | { kind: 'fresh' | 'stale'; sessions: TrainingSession[]; cachedAt: string; error?: ApiError }
  | { kind: 'denied' | 'error'; sessions: []; error: ApiError };

export type SessionDetailResult =
  | { kind: 'fresh' | 'stale'; session: TrainingSession; cachedAt: string; error?: ApiError }
  | { kind: 'denied' | 'not-found' | 'error'; session: null; error: ApiError };

function normalizeError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  return new ApiError('The request could not be completed.', 'http');
}

export function createSessionRepository({ api, cache, now = () => new Date() }: RepositoryDependencies) {
  return {
    async refreshList(userId: string, token: string, onUnauthorized?: () => void | Promise<void>): Promise<SessionListResult> {
      try {
        const sessions = await api.getSessions(token, onUnauthorized);
        const cachedAt = now().toISOString();
        await cache.writeSessions(userId, sessions);
        return { kind: 'fresh', sessions, cachedAt };
      } catch (cause) {
        const error = normalizeError(cause);
        if (error.status === 401 || error.status === 403) {
          await cache.clearUser(userId);
          return { kind: 'denied', sessions: [], error };
        }
        if (error.kind === 'network') {
          const cached = await cache.readSessions(userId);
          if (cached) return { kind: 'stale', ...cached, error };
        }
        return { kind: 'error', sessions: [], error };
      }
    },

    async fetchDetail(
      userId: string,
      token: string,
      sessionId: string,
      onUnauthorized?: () => void | Promise<void>,
    ): Promise<SessionDetailResult> {
      try {
        const session = await api.getSession(token, sessionId, onUnauthorized);
        const cachedAt = now().toISOString();
        await cache.writeSession(userId, session);
        return { kind: 'fresh', session, cachedAt };
      } catch (cause) {
        const error = normalizeError(cause);
        if (error.status === 401) {
          await cache.clearUser(userId);
          return { kind: 'denied', session: null, error };
        }
        if (error.status === 403) {
          await cache.removeSession(userId, sessionId);
          return { kind: 'denied', session: null, error };
        }
        if (error.status === 404) {
          await cache.removeSession(userId, sessionId);
          return { kind: 'not-found', session: null, error };
        }
        if (error.kind === 'network') {
          const cached = await cache.readSession(userId, sessionId);
          if (cached) return { kind: 'stale', session: cached.session, cachedAt: cached.cachedAt, error };
        }
        return { kind: 'error', session: null, error };
      }
    },
  };
}
