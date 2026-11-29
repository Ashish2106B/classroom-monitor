const sessionIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isValidSessionId(value: unknown): value is string {
  return typeof value === 'string' && sessionIdPattern.test(value);
}

export function parseSessionDeepLink(url: string | null): string | null {
  if (!url) return null;
  const match = /^classroommonitor:\/\/{1,2}session\/([0-9a-f-]{36})\/?(?:\?.*)?(?:#.*)?$/i.exec(url);
  return match && isValidSessionId(match[1]) ? match[1] : null;
}

export function sessionIdFromNotificationData(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const value = data as Record<string, unknown>;
  return value.kind === 'session' && isValidSessionId(value.sessionId) ? value.sessionId : null;
}

export function createNotificationResponseGate(now: () => number = Date.now, duplicateWindowMs = 1500) {
  let previousKey: string | null = null;
  let previousAt = 0;
  return (key: string): boolean => {
    const currentTime = now();
    if (key === previousKey && currentTime - previousAt < duplicateWindowMs) return false;
    previousKey = key;
    previousAt = currentTime;
    return true;
  };
}

export function createSessionNavigationQueue({
  navigate,
  getCurrentSessionId,
}: {
  navigate: (sessionId: string) => void;
  getCurrentSessionId: () => string | null;
}) {
  let pendingSessionId: string | null = null;
  let ready = false;
  let authenticated = false;

  function flush(): boolean {
    if (!ready || !authenticated || !pendingSessionId) return false;
    const sessionId = pendingSessionId;
    pendingSessionId = null;
    if (getCurrentSessionId() !== sessionId) navigate(sessionId);
    return true;
  }

  return {
    receive(sessionId: unknown): boolean {
      if (!isValidSessionId(sessionId)) return false;
      pendingSessionId = sessionId;
      flush();
      return true;
    },
    setAvailability(nextReady: boolean, nextAuthenticated: boolean) {
      ready = nextReady;
      authenticated = nextAuthenticated;
      flush();
    },
  };
}
