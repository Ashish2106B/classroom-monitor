const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, before, test } = require('node:test');
const ts = require('typescript');

let tempRoot;
let apiClient;
let sessionsApi;
let cacheModule;
let repositoryModule;
let originalApiUrl;
let originalFetch;

function compile(sourceRelativePath, outputRelativePath) {
  const sourcePath = path.join(__dirname, '..', 'src', sourceRelativePath);
  const outputPath = path.join(tempRoot, outputRelativePath);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const compiled = ts.transpileModule(fs.readFileSync(sourcePath, 'utf8'), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
  }).outputText;
  fs.writeFileSync(outputPath, compiled);
  return require(outputPath);
}

before(() => {
  originalApiUrl = process.env.EXPO_PUBLIC_API_URL;
  originalFetch = global.fetch;
  process.env.EXPO_PUBLIC_API_URL = 'http://127.0.0.1:5050/api';
  tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'classroom-monitor-sessions-test-'));
  compile('types/domain.ts', 'src/types/domain.js');
  apiClient = compile('services/apiClient.ts', 'src/services/apiClient.js');
  sessionsApi = compile('services/sessionsApi.ts', 'src/services/sessionsApi.js');
  cacheModule = compile('storage/sessionCacheCore.ts', 'src/storage/sessionCacheCore.js');
  repositoryModule = compile('services/sessionRepository.ts', 'src/services/sessionRepository.js');
});

after(() => {
  global.fetch = originalFetch;
  if (originalApiUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = originalApiUrl;
  if (tempRoot) fs.rmSync(tempRoot, { recursive: true, force: true });
});

const firstSession = {
  id: '824d4055-f082-4a23-9c90-af603341c999',
  title: 'Electrical Installation Basics',
  courseName: 'Electrical Installation',
  jobRole: 'Trainee Electrician',
  trainerName: 'Example Trainer',
  startTime: '2026-11-28T09:00:00.000Z',
  endTime: '2026-11-28T12:00:00.000Z',
  status: 'SCHEDULED',
  classroomId: 'e1b2a0c9-2340-4c97-a0e0-1324bde73542',
  createdAt: '2026-11-27T11:00:00.000Z',
  updatedAt: '2026-11-27T11:00:00.000Z',
};
const secondSession = { ...firstSession, id: 'f991669b-e71f-49d6-917c-72e35a2d43b4', title: 'Electrical Safety' };
const userId = '8ee44d00-f9b5-443b-8aa2-3a0d11266e30';

function memoryStorage() {
  const values = new Map();
  return {
    values,
    async getItem(key) { return values.has(key) ? values.get(key) : null; },
    async setItem(key, value) { values.set(key, value); },
    async removeItem(key) { values.delete(key); },
  };
}

function apiResponse(status, payload) {
  return new Response(payload === null ? '' : JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function makeRepository({ api, cache }) {
  return repositoryModule.createSessionRepository({
    api,
    cache,
    now: () => new Date('2026-11-29T09:00:00.000Z'),
  });
}

test('session list request uses authenticated endpoint and backend response shape', async () => {
  let request;
  global.fetch = async (url, options) => {
    request = { url, options };
    return apiResponse(200, { success: true, message: 'Training sessions retrieved successfully', data: [firstSession] });
  };
  assert.deepEqual(await sessionsApi.getSessions('private-token'), [firstSession]);
  assert.equal(request.url, 'http://127.0.0.1:5050/api/sessions');
  assert.equal(request.options.headers.Authorization, 'Bearer private-token');
});

test('empty session list and malformed server payload are handled correctly', async () => {
  global.fetch = async () => apiResponse(200, { success: true, message: 'ok', data: [] });
  assert.deepEqual(await sessionsApi.getSessions('token'), []);
  global.fetch = async () => apiResponse(200, { success: true, data: [{ ...firstSession, status: 'UNKNOWN' }] });
  await assert.rejects(sessionsApi.getSessions('token'), (error) => error.kind === 'invalid-response');
});

test('session detail request uses the ID route parameter and rejects malformed IDs locally', async () => {
  let request;
  global.fetch = async (url, options) => {
    request = { url, options };
    return apiResponse(200, { success: true, message: 'Training session retrieved successfully', data: firstSession });
  };
  assert.deepEqual(await sessionsApi.getSession('private-token', firstSession.id), firstSession);
  assert.equal(request.url, `http://127.0.0.1:5050/api/sessions/${firstSession.id}`);
  assert.equal(request.options.headers.Authorization, 'Bearer private-token');

  let fetched = false;
  global.fetch = async () => { fetched = true; return apiResponse(200, null); };
  await assert.rejects(sessionsApi.getSession('token', '../other-session'), (error) => error.status === 400);
  assert.equal(fetched, false);
});

test('session cache saves structured JSON and restores sessions with a timestamp', async () => {
  const storage = memoryStorage();
  const cache = cacheModule.createSessionCache(storage, () => new Date('2026-11-29T09:00:00.000Z'));
  assert.equal(await cache.writeSessions(userId, [firstSession]), true);
  const [key, serialized] = [...storage.values.entries()][0];
  assert.match(key, /classroom-monitor\.sessions\.v1:/);
  assert.equal(JSON.parse(serialized).sessions[0].id, firstSession.id);
  assert.deepEqual(await cache.readSessions(userId), {
    cachedAt: '2026-11-29T09:00:00.000Z',
    sessions: [firstSession],
  });
});

test('corrupted cache data is ignored and removed without throwing', async () => {
  const storage = memoryStorage();
  const cache = cacheModule.createSessionCache(storage);
  const key = `classroom-monitor.sessions.v1:${encodeURIComponent(userId)}`;
  storage.values.set(key, '{broken json');
  assert.equal(await cache.readSessions(userId), null);
  assert.equal(storage.values.has(key), false);
});

test('a successful refresh replaces stale cached sessions', async () => {
  const storage = memoryStorage();
  const cache = cacheModule.createSessionCache(storage, () => new Date('2026-11-29T09:00:00.000Z'));
  await cache.writeSessions(userId, [firstSession]);
  const repository = makeRepository({ api: { getSessions: async () => [secondSession] }, cache });
  const result = await repository.refreshList(userId, 'token');
  assert.equal(result.kind, 'fresh');
  assert.deepEqual(result.sessions, [secondSession]);
  assert.deepEqual((await cache.readSessions(userId)).sessions, [secondSession]);
});

test('API unavailable returns visibly stale cache, or a retryable error without cache', async () => {
  const emptyCache = cacheModule.createSessionCache(memoryStorage());
  const unavailableApi = { getSessions: async () => { throw new apiClient.ApiError('offline', 'network'); } };
  const withoutCache = await makeRepository({ api: unavailableApi, cache: emptyCache }).refreshList(userId, 'token');
  assert.equal(withoutCache.kind, 'error');
  assert.equal(withoutCache.error.kind, 'network');

  const storage = memoryStorage();
  const cache = cacheModule.createSessionCache(storage);
  await cache.writeSessions(userId, [firstSession]);
  const withCache = await makeRepository({ api: unavailableApi, cache }).refreshList(userId, 'token');
  assert.equal(withCache.kind, 'stale');
  assert.deepEqual(withCache.sessions, [firstSession]);
});

test('401 and 403 session list responses clear cache and never return stale data', async () => {
  for (const status of [401, 403]) {
    const storage = memoryStorage();
    const cache = cacheModule.createSessionCache(storage);
    await cache.writeSessions(userId, [firstSession]);
    const api = { getSessions: async () => { throw new apiClient.ApiError('denied', status === 401 ? 'unauthorized' : 'http', status); } };
    const result = await makeRepository({ api, cache }).refreshList(userId, 'token');
    assert.equal(result.kind, 'denied');
    assert.deepEqual(result.sessions, []);
    assert.equal(await cache.readSessions(userId), null);
  }
});

test('detail fetch uses only the session ID, then writes and restores cached detail', async () => {
  const storage = memoryStorage();
  const cache = cacheModule.createSessionCache(storage, () => new Date('2026-11-29T09:00:00.000Z'));
  const calls = [];
  const api = {
    getSession: async (token, id) => { calls.push({ token, id }); return firstSession; },
  };
  const repository = makeRepository({ api, cache });
  const result = await repository.fetchDetail(userId, 'session-token', firstSession.id);
  assert.equal(calls.length, 1);
  assert.deepEqual(calls[0], { token: 'session-token', id: firstSession.id });
  assert.equal(result.kind, 'fresh');
  const cached = await cache.readSession(userId, firstSession.id);
  assert.equal(cached.session.title, firstSession.title);
  assert.equal(cached.cachedAt, '2026-11-29T09:00:00.000Z');
});

test('detail 403 and 404 remove cached data; unauthorized clears the user cache', async () => {
  for (const status of [401, 403, 404]) {
    const storage = memoryStorage();
    const cache = cacheModule.createSessionCache(storage);
    await cache.writeSessions(userId, [firstSession]);
    const api = { getSession: async () => { throw new apiClient.ApiError('denied', status === 401 ? 'unauthorized' : 'http', status); } };
    const result = await makeRepository({ api, cache }).fetchDetail(userId, 'token', firstSession.id);
    assert.equal(result.kind, status === 404 ? 'not-found' : 'denied');
    assert.equal(await cache.readSession(userId, firstSession.id), null);
  }
});

test('cached detail is useful offline but is removed after access is denied', async () => {
  const storage = memoryStorage();
  const cache = cacheModule.createSessionCache(storage);
  await cache.writeSession(userId, firstSession);
  const offlineApi = { getSession: async () => { throw new apiClient.ApiError('offline', 'network'); } };
  const stale = await makeRepository({ api: offlineApi, cache }).fetchDetail(userId, 'token', firstSession.id);
  assert.equal(stale.kind, 'stale');
  assert.equal(stale.session.id, firstSession.id);

  const deniedApi = { getSession: async () => { throw new apiClient.ApiError('denied', 'http', 403); } };
  const denied = await makeRepository({ api: deniedApi, cache }).fetchDetail(userId, 'token', firstSession.id);
  assert.equal(denied.kind, 'denied');
  assert.equal(denied.session, null);
  assert.equal(await cache.readSession(userId, firstSession.id), null);
});
