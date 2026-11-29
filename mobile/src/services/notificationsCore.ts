export type NotificationPermission = 'granted' | 'denied' | 'unavailable';

export type NotificationPermissionResult = {
  status: NotificationPermission;
  canAskAgain: boolean;
};

type NotificationPayload = {
  title: string;
  body: string;
  data: Record<string, string>;
};

type Dependencies = {
  getPermissions: () => Promise<{ granted: boolean; canAskAgain: boolean }>;
  requestPermissions: () => Promise<{ granted: boolean; canAskAgain: boolean }>;
  schedule: (payload: NotificationPayload) => Promise<unknown>;
  storage: {
    getItem: (key: string) => Promise<string | null>;
    setItem: (key: string, value: string) => Promise<void>;
  };
};

const dedupeStorageKey = 'classroom-monitor.local-notification-keys.v1';
const sessionIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function permissionResult(result: { granted: boolean; canAskAgain: boolean }): NotificationPermissionResult {
  return { status: result.granted ? 'granted' : 'denied', canAskAgain: result.canAskAgain };
}

export function createLocalNotificationService({ getPermissions, requestPermissions, schedule, storage }: Dependencies) {
  const scheduledKeys = new Set<string>();
  const inFlight = new Map<string, Promise<boolean>>();

  async function getPermission(): Promise<NotificationPermissionResult> {
    try {
      return permissionResult(await getPermissions());
    } catch {
      return { status: 'unavailable', canAskAgain: false };
    }
  }

  async function requestPermission(): Promise<NotificationPermissionResult> {
    try {
      const current = await getPermissions();
      if (current.granted) return permissionResult(current);
      return permissionResult(await requestPermissions());
    } catch {
      return { status: 'unavailable', canAskAgain: false };
    }
  }

  async function scheduleOnce(key: string, payload: NotificationPayload): Promise<boolean> {
    const ongoing = inFlight.get(key);
    if (ongoing) return ongoing;

    const task = (async () => {
      const permission = await getPermission();
      if (permission.status !== 'granted') return false;

      if (!scheduledKeys.has(key)) {
        try {
          const stored = await storage.getItem(dedupeStorageKey);
          const values: unknown = stored ? JSON.parse(stored) : [];
          if (Array.isArray(values)) {
            for (const value of values) if (typeof value === 'string') scheduledKeys.add(value);
          }
        } catch {
          // Notifications remain optional if local persistence is unavailable.
        }
      }
      if (scheduledKeys.has(key)) return false;

      await schedule(payload);
      scheduledKeys.add(key);
      try {
        await storage.setItem(dedupeStorageKey, JSON.stringify([...scheduledKeys].slice(-200)));
      } catch {
        // In-memory deduplication still prevents repeats during this app run.
      }
      return true;
    })().catch(() => false).finally(() => inFlight.delete(key));
    inFlight.set(key, task);
    return task;
  }

  async function notifyImageUploaded(input: {
    sessionId: string;
    imageId: string;
    isViewingSession: boolean;
  }): Promise<boolean> {
    if (input.isViewingSession || !sessionIdPattern.test(input.sessionId) || !sessionIdPattern.test(input.imageId)) return false;
    return scheduleOnce(`image-upload:${input.imageId}`, {
      title: 'Classroom photo uploaded',
      body: 'Your photo was saved. Tap to return to the session.',
      data: { kind: 'session', sessionId: input.sessionId },
    });
  }

  async function notifyAnalysisTransition(input: {
    sessionId: string;
    analysisId: string;
    status: 'COMPLETED' | 'FAILED';
    isViewingSession: boolean;
  }): Promise<boolean> {
    if (input.isViewingSession || !sessionIdPattern.test(input.sessionId) || !sessionIdPattern.test(input.analysisId)) return false;
    const completed = input.status === 'COMPLETED';
    return scheduleOnce(`analysis:${input.analysisId}:${input.status}`, {
      title: completed ? 'Analysis finished' : 'Analysis needs attention',
      body: completed ? 'A session image analysis is ready to review.' : 'A session image analysis failed. You can retry it.',
      data: { kind: 'session', sessionId: input.sessionId },
    });
  }

  return { getPermission, requestPermission, notifyImageUploaded, notifyAnalysisTransition };
}
