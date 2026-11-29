import { isTrainingSession } from '../types/domain';
import type { TrainingSession } from '../types/domain';

export type SessionCacheSnapshot = {
  cachedAt: string;
  sessions: TrainingSession[];
};

type CachedDetail = {
  cachedAt: string;
  session: TrainingSession;
};

type SessionCacheEnvelope = {
  version: 1;
  sessionsCachedAt: string | null;
  sessions: TrainingSession[];
  details: Record<string, CachedDetail>;
};

export type KeyValueStorage = {
  getItem: (key: string) => Promise<string | null>;
  setItem: (key: string, value: string) => Promise<void>;
  removeItem: (key: string) => Promise<void>;
};

const cachePrefix = 'classroom-monitor.sessions.v1:';

function cacheKey(userId: string): string {
  return `${cachePrefix}${encodeURIComponent(userId)}`;
}

function isEnvelope(value: unknown): value is SessionCacheEnvelope {
  if (!value || typeof value !== 'object') return false;
  const cache = value as Record<string, unknown>;
  if (
    cache.version !== 1
    || (cache.sessionsCachedAt !== null
      && (typeof cache.sessionsCachedAt !== 'string' || Number.isNaN(Date.parse(cache.sessionsCachedAt))))
    || !Array.isArray(cache.sessions)
    || !cache.sessions.every(isTrainingSession)
    || !cache.details
    || typeof cache.details !== 'object'
    || Array.isArray(cache.details)
  ) return false;

  return Object.entries(cache.details as Record<string, unknown>).every(([id, value]) => {
    if (!value || typeof value !== 'object') return false;
    const detail = value as Record<string, unknown>;
    return typeof detail.cachedAt === 'string'
      && !Number.isNaN(Date.parse(detail.cachedAt))
      && isTrainingSession(detail.session)
      && detail.session.id === id;
  });
}

export function createSessionCache(storage: KeyValueStorage, now: () => Date = () => new Date()) {
  async function readEnvelope(userId: string): Promise<SessionCacheEnvelope | null> {
    const key = cacheKey(userId);
    try {
      const serialized = await storage.getItem(key);
      if (serialized === null) return null;
      const parsed: unknown = JSON.parse(serialized);
      if (isEnvelope(parsed)) return parsed;
      await storage.removeItem(key).catch(() => {});
      return null;
    } catch {
      // Storage may be unavailable or JSON may have been corrupted. Ignore the cache safely.
      try { await storage.removeItem(key); } catch { /* Ignore a second storage failure. */ }
      return null;
    }
  }

  async function writeEnvelope(userId: string, envelope: SessionCacheEnvelope): Promise<boolean> {
    try {
      await storage.setItem(cacheKey(userId), JSON.stringify(envelope));
      return true;
    } catch {
      return false;
    }
  }

  return {
    async readSessions(userId: string): Promise<SessionCacheSnapshot | null> {
      const envelope = await readEnvelope(userId);
      return envelope?.sessionsCachedAt
        ? { cachedAt: envelope.sessionsCachedAt, sessions: envelope.sessions }
        : null;
    },

    async writeSessions(userId: string, sessions: TrainingSession[]): Promise<boolean> {
      if (!sessions.every(isTrainingSession)) return false;
      return writeEnvelope(userId, {
        version: 1,
        sessionsCachedAt: now().toISOString(),
        sessions,
        details: {},
      });
    },

    async readSession(userId: string, sessionId: string): Promise<SessionCacheSnapshot & { session: TrainingSession } | null> {
      const envelope = await readEnvelope(userId);
      if (!envelope) return null;
      const detail = envelope.details[sessionId];
      const session = detail?.session ?? envelope.sessions.find((candidate) => candidate.id === sessionId);
      const cachedAt = detail?.cachedAt ?? envelope.sessionsCachedAt;
      return session && cachedAt ? { cachedAt, sessions: envelope.sessions, session } : null;
    },

    async writeSession(userId: string, session: TrainingSession): Promise<boolean> {
      if (!isTrainingSession(session)) return false;
      const existing = await readEnvelope(userId);
      return writeEnvelope(userId, {
        version: 1,
        sessionsCachedAt: existing?.sessionsCachedAt ?? null,
        sessions: existing?.sessions ?? [],
        details: {
          ...(existing?.details ?? {}),
          [session.id]: { cachedAt: now().toISOString(), session },
        },
      });
    },

    async removeSession(userId: string, sessionId: string): Promise<void> {
      const existing = await readEnvelope(userId);
      if (!existing) return;
      const details = { ...existing.details };
      delete details[sessionId];
      await writeEnvelope(userId, {
        ...existing,
        sessions: existing.sessions.filter((session) => session.id !== sessionId),
        details,
      });
    },

    async clearUser(userId: string): Promise<void> {
      try { await storage.removeItem(cacheKey(userId)); } catch { /* Cache cleanup must not block auth state. */ }
    },
  };
}
