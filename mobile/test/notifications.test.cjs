const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, before, test } = require('node:test');
const ts = require('typescript');

const sessionId = '81c51949-0464-49ab-8cea-9354f187fa94';
const secondSessionId = '921c4e73-a7cb-4e37-bf81-312a081ac94a';
const imageId = 'f92f7ced-c53b-445c-a80d-285bcb61f02c';
const analysisId = '903ef02f-e499-4a6f-a3d5-40cd207403f1';
let temporaryRoot;
let notifications;
let navigation;

function compile(relativePath, outputPath) {
  const source = fs.readFileSync(path.join(__dirname, '..', 'src', relativePath), 'utf8');
  const output = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const destination = path.join(temporaryRoot, outputPath);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.writeFileSync(destination, output);
  return require(destination);
}

before(() => {
  temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'classroom-monitor-notifications-test-'));
  notifications = compile('services/notificationsCore.ts', 'services/notificationsCore.js');
  navigation = compile('services/sessionNavigation.ts', 'services/sessionNavigation.js');
});

after(() => fs.rmSync(temporaryRoot, { recursive: true, force: true }));

function harness({ granted = true, canAskAgain = true, unavailable = false } = {}) {
  const values = new Map();
  const scheduled = [];
  let requested = 0;
  const service = notifications.createLocalNotificationService({
    getPermissions: async () => {
      if (unavailable) throw new Error('native notification API unavailable');
      return { granted, canAskAgain };
    },
    requestPermissions: async () => {
      requested += 1;
      return { granted, canAskAgain };
    },
    schedule: async (payload) => { scheduled.push(payload); },
    storage: {
      getItem: async (key) => values.get(key) ?? null,
      setItem: async (key, value) => { values.set(key, value); },
    },
  });
  return { service, scheduled, values, requestCount: () => requested };
}

test('permission request distinguishes granted, denied, and unavailable runtimes', async () => {
  const granted = harness();
  assert.deepEqual(await granted.service.requestPermission(), { status: 'granted', canAskAgain: true });
  assert.equal(granted.requestCount(), 0, 'an already granted permission does not prompt again');

  const denied = harness({ granted: false, canAskAgain: false });
  assert.deepEqual(await denied.service.requestPermission(), { status: 'denied', canAskAgain: false });
  assert.equal(denied.requestCount(), 1);

  const unavailable = harness({ unavailable: true });
  assert.deepEqual(await unavailable.service.getPermission(), { status: 'unavailable', canAskAgain: false });
  assert.deepEqual(await unavailable.service.requestPermission(), { status: 'unavailable', canAskAgain: false });
});

test('upload notifications schedule locally with a session target and suppress the visible session', async () => {
  const { service, scheduled } = harness();
  assert.equal(await service.notifyImageUploaded({ sessionId, imageId, isViewingSession: true }), false);
  assert.equal(scheduled.length, 0);

  assert.equal(await service.notifyImageUploaded({ sessionId, imageId, isViewingSession: false }), true);
  assert.deepEqual(scheduled[0], {
    title: 'Classroom photo uploaded',
    body: 'Your photo was saved. Tap to return to the session.',
    data: { kind: 'session', sessionId },
  });
});

test('denied permissions and unavailable notification APIs never break normal work', async () => {
  const denied = harness({ granted: false });
  assert.equal(await denied.service.notifyImageUploaded({ sessionId, imageId, isViewingSession: false }), false);
  assert.equal(denied.scheduled.length, 0);

  const unavailable = harness({ unavailable: true });
  assert.equal(await unavailable.service.notifyImageUploaded({ sessionId, imageId, isViewingSession: false }), false);
  assert.equal(unavailable.scheduled.length, 0);
});

test('duplicate upload and analysis transition notifications are prevented across service instances', async () => {
  const first = harness();
  assert.equal(await first.service.notifyImageUploaded({ sessionId, imageId, isViewingSession: false }), true);
  assert.equal(await first.service.notifyAnalysisTransition({ sessionId, analysisId, status: 'COMPLETED', isViewingSession: false }), true);

  const secondScheduled = [];
  const second = notifications.createLocalNotificationService({
    getPermissions: async () => ({ granted: true, canAskAgain: false }),
    requestPermissions: async () => ({ granted: true, canAskAgain: false }),
    schedule: async (payload) => { secondScheduled.push(payload); },
    storage: {
      getItem: async (key) => first.values.get(key) ?? null,
      setItem: async (key, value) => { first.values.set(key, value); },
    },
  });
  assert.equal(await second.notifyImageUploaded({ sessionId, imageId, isViewingSession: false }), false);
  assert.equal(await second.notifyAnalysisTransition({ sessionId, analysisId, status: 'COMPLETED', isViewingSession: false }), false);
  assert.equal(secondScheduled.length, 0);
  assert.equal(first.scheduled.length, 2);
});

test('analysis transitions notify only for terminal outcomes and not while viewing the session', async () => {
  const { service, scheduled } = harness();
  assert.equal(await service.notifyAnalysisTransition({ sessionId, analysisId, status: 'FAILED', isViewingSession: true }), false);
  assert.equal(await service.notifyAnalysisTransition({ sessionId, analysisId, status: 'FAILED', isViewingSession: false }), true);
  assert.equal(scheduled[0].title, 'Analysis needs attention');
});

test('notification payloads and deep links accept only valid session UUIDs', () => {
  assert.equal(navigation.sessionIdFromNotificationData({ kind: 'session', sessionId }), sessionId);
  assert.equal(navigation.sessionIdFromNotificationData({ kind: 'session', sessionId: '../admin' }), null);
  assert.equal(navigation.sessionIdFromNotificationData({ sessionId }), null);
  assert.equal(navigation.parseSessionDeepLink(`classroommonitor://session/${sessionId}`), sessionId);
  assert.equal(navigation.parseSessionDeepLink(`classroommonitor:///session/${sessionId}`), sessionId);
  assert.equal(navigation.parseSessionDeepLink('classroommonitor://session/not-a-uuid'), null);
  assert.equal(navigation.parseSessionDeepLink('https://example.invalid/session/123'), null);
});

test('cold-start and background taps wait for authentication and navigation readiness, then route once', () => {
  const calls = [];
  let currentSessionId = null;
  const queue = navigation.createSessionNavigationQueue({
    navigate: (id) => { calls.push(id); currentSessionId = id; },
    getCurrentSessionId: () => currentSessionId,
  });

  assert.equal(queue.receive('invalid-session-id'), false);
  assert.equal(queue.receive(sessionId), true);
  queue.setAvailability(false, false);
  queue.setAvailability(true, false);
  assert.deepEqual(calls, []);
  queue.setAvailability(true, true);
  assert.deepEqual(calls, [sessionId]);

  queue.receive(sessionId);
  assert.deepEqual(calls, [sessionId]);
  currentSessionId = null;
  queue.receive(secondSessionId);
  assert.deepEqual(calls, [sessionId, secondSessionId]);
});

test('notification response handling deduplicates startup and live-listener delivery', () => {
  let now = 1000;
  const gate = navigation.createNotificationResponseGate(() => now);
  assert.equal(gate('notification-1:default'), true);
  assert.equal(gate('notification-1:default'), false);
  now += 2000;
  assert.equal(gate('notification-1:default'), true);
});
