const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, before, test } = require('node:test');
const ts = require('typescript');

let compiledRoot;
let authApi;
let apiClient;
let authSession;
let singleFlight;
let roleTabs;
let originalApiUrl;
let originalFetch;

function compileTypeScript(sourceRelativePath, outputRelativePath) {
  const sourcePath = path.join(__dirname, '..', 'src', sourceRelativePath);
  const outputPath = path.join(compiledRoot, outputRelativePath);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const source = fs.readFileSync(sourcePath, 'utf8');
  const compiled = ts.transpileModule(source, {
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
  compiledRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'classroom-monitor-auth-test-'));
  process.env.EXPO_PUBLIC_API_URL = 'http://127.0.0.1:5050/api';
  apiClient = compileTypeScript('services/apiClient.ts', 'src/services/apiClient.js');
  authApi = compileTypeScript('services/authApi.ts', 'src/services/authApi.js');
  authSession = compileTypeScript('state/authSession.ts', 'src/state/authSession.js');
  singleFlight = compileTypeScript('services/singleFlight.ts', 'src/services/singleFlight.js');
  roleTabs = compileTypeScript('navigation/roleTabs.ts', 'src/navigation/roleTabs.js');
});

after(() => {
  global.fetch = originalFetch;
  if (originalApiUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = originalApiUrl;
  if (compiledRoot) fs.rmSync(compiledRoot, { recursive: true, force: true });
});

const user = {
  id: '38cf55b0-b1a8-49e6-9be8-6cb553541a6f',
  fullName: 'Temporary Test User',
  email: 'mobile-test@example.invalid',
  role: 'INSTITUTION_MANAGER',
  institutionId: '818cf21e-a8a6-4e6b-a922-c62dc168428b',
};

test('login follows backend contract and sends no bearer token', async () => {
  let request;
  global.fetch = async (url, options) => {
    request = { url, options };
    return new Response(JSON.stringify({ success: true, message: 'Login successful', token: 'test-jwt', data: user }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  const result = await authApi.login(user.email, 'temporary-password');
  assert.equal(request.url, 'http://127.0.0.1:5050/api/auth/login');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.headers['Content-Type'], 'application/json');
  assert.equal(request.options.headers.Authorization, undefined);
  assert.deepEqual(JSON.parse(request.options.body), { email: user.email, password: 'temporary-password' });
  assert.equal(result.data.role, 'INSTITUTION_MANAGER');
});

test('current-user request attaches the JWT and validates backend role values', async () => {
  let request;
  global.fetch = async (url, options) => {
    request = { url, options };
    return new Response(JSON.stringify({ success: true, message: 'Authenticated user retrieved', data: user }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  const result = await authApi.getCurrentUser('private-test-token');
  assert.equal(request.url, 'http://127.0.0.1:5050/api/auth/me');
  assert.equal(request.options.headers.Authorization, 'Bearer private-test-token');
  assert.equal(result.id, user.id);

  global.fetch = async () => new Response(JSON.stringify({ success: true, data: { ...user, role: 'SUPERUSER' } }), { status: 200 });
  await assert.rejects(authApi.getCurrentUser('private-test-token'), (error) => error.kind === 'invalid-response');
});

test('unauthorized authenticated requests clear credentials without exposing the token', async () => {
  global.fetch = async () => new Response(JSON.stringify({ success: false, message: 'Authentication required' }), { status: 401 });
  let cleared = 0;
  await assert.rejects(
    authApi.getCurrentUser('secret-token-value', async () => { cleared += 1; }),
    (error) => error.status === 401
      && error.kind === 'unauthorized'
      && !error.message.includes('secret-token-value'),
  );
  assert.equal(cleared, 1);
});

test('API client normalizes network and server errors without leaking internals', async () => {
  global.fetch = async () => { throw new Error('socket details containing secret'); };
  await assert.rejects(apiClient.apiRequest('/auth/login'), (error) => error.kind === 'network' && !error.message.includes('secret'));

  global.fetch = async () => new Response(JSON.stringify({ message: 'database password and stack trace' }), { status: 500 });
  await assert.rejects(apiClient.apiRequest('/auth/me'), (error) => error.status === 500 && !error.message.includes('password'));
});

test('restore handles missing, valid, expired, unavailable, and inaccessible credentials', async () => {
  let cleared = 0;
  let loaded = 0;
  const missing = await authSession.restoreAuthSession({
    readToken: async () => null,
    getUser: async () => { loaded += 1; return user; },
    clearToken: async () => { cleared += 1; },
  });
  assert.equal(missing.status, 'unauthenticated');
  assert.equal(loaded, 0);
  assert.equal(cleared, 0);

  const valid = await authSession.restoreAuthSession({
    readToken: async () => 'saved-token',
    getUser: async (token) => { assert.equal(token, 'saved-token'); return user; },
    clearToken: async () => { cleared += 1; },
  });
  assert.equal(valid.status, 'authenticated');
  assert.equal(valid.user.role, 'INSTITUTION_MANAGER');

  const expired = await authSession.restoreAuthSession({
    readToken: async () => 'expired-token',
    getUser: async () => { throw Object.assign(new Error('Session expired'), { status: 401 }); },
    clearToken: async () => { cleared += 1; },
  });
  assert.equal(expired.status, 'unauthenticated');
  assert.equal(cleared, 1);

  const unavailable = await authSession.restoreAuthSession({
    readToken: async () => 'saved-for-offline-user',
    getUser: async () => { throw Object.assign(new Error('Server unavailable'), { kind: 'network' }); },
    clearToken: async () => { cleared += 1; },
  });
  assert.equal(unavailable.status, 'unauthenticated');
  assert.equal(cleared, 1, 'network failure does not erase a potentially valid saved token');

  const inaccessible = await authSession.restoreAuthSession({
    readToken: async () => { throw new Error('native keychain failure'); },
    getUser: async () => user,
    clearToken: async () => { cleared += 1; },
  });
  assert.equal(inaccessible.status, 'unauthenticated');
  assert.equal(cleared, 2);
});

test('login persists only the token, logout clears it, and duplicate submits share one request', async () => {
  let saved;
  const authenticated = await authSession.createAuthenticatedState('user@example.invalid', 'never-persist-this-password', {
    login: async (email, password) => {
      assert.equal(email, 'user@example.invalid');
      assert.equal(password, 'never-persist-this-password');
      return { token: 'token-for-secure-store', data: user };
    },
    saveToken: async (token) => { saved = token; },
  });
  assert.equal(authenticated.status, 'authenticated');
  assert.equal(saved, 'token-for-secure-store');

  let signedOut = false;
  let tokenCleared = false;
  await authSession.signOutAuthSession(async () => { tokenCleared = true; }, () => { signedOut = true; });
  assert.equal(signedOut, true);
  assert.equal(tokenCleared, true);

  let calls = 0;
  let release;
  const pendingTask = new Promise((resolve) => { release = resolve; });
  const guardedLogin = singleFlight.singleFlight(async () => {
    calls += 1;
    await pendingTask;
    return 'complete';
  });
  const first = guardedLogin();
  const duplicate = guardedLogin();
  assert.strictEqual(first, duplicate);
  await Promise.resolve();
  assert.equal(calls, 1);
  release();
  assert.equal(await first, 'complete');
});

test('secure-storage failures remain signed out and report the failure', async () => {
  await assert.rejects(
    authSession.createAuthenticatedState('user@example.invalid', 'temporary-password', {
      login: async () => ({ token: 'temporary-token', data: user }),
      saveToken: async () => { throw new Error('native secure-store unavailable'); },
    }),
    (error) => error.name === 'AuthStorageError' && !error.message.includes('temporary-token'),
  );

  let transitioned = false;
  await assert.rejects(
    authSession.signOutAuthSession(
      async () => { throw new Error('native secure-store unavailable'); },
      () => { transitioned = true; },
    ),
  );
  assert.equal(transitioned, true, 'authenticated routes are removed before secure-storage cleanup');
});

test('tab routes match only the session endpoint roles', () => {
  assert.deepEqual(roleTabs.getTabsForRole('ADMIN'), ['Dashboard', 'Sessions', 'Profile']);
  assert.deepEqual(roleTabs.getTabsForRole('INSTITUTION_MANAGER'), ['Dashboard', 'Sessions', 'Profile']);
  assert.deepEqual(roleTabs.getTabsForRole('MONITOR'), ['Dashboard', 'Profile']);
});
