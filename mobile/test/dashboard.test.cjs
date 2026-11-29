const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, before, test } = require('node:test');
const ts = require('typescript');

let tempRoot;
let originalApiUrl;
let originalFetch;
let classroomsApi;
let dashboardMetrics;

function compile(sourceRelativePath, outputRelativePath) {
  const sourcePath = path.join(__dirname, '..', 'src', sourceRelativePath);
  const outputPath = path.join(tempRoot, outputRelativePath);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  const compiled = ts.transpileModule(fs.readFileSync(sourcePath, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  fs.writeFileSync(outputPath, compiled);
  return require(outputPath);
}

before(() => {
  originalApiUrl = process.env.EXPO_PUBLIC_API_URL;
  originalFetch = global.fetch;
  process.env.EXPO_PUBLIC_API_URL = 'http://127.0.0.1:5050/api';
  tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'classroom-monitor-dashboard-test-'));
  fs.mkdirSync(path.join(tempRoot, 'src', 'services'), { recursive: true });
  fs.copyFileSync(path.join(__dirname, '..', 'src', 'services', 'apiConfig.js'), path.join(tempRoot, 'src', 'services', 'apiConfig.js'));
  compile('services/apiClient.ts', 'src/services/apiClient.js');
  classroomsApi = compile('services/classroomsApi.ts', 'src/services/classroomsApi.js');
  dashboardMetrics = compile('services/dashboardMetrics.ts', 'src/services/dashboardMetrics.js');
});

after(() => {
  global.fetch = originalFetch;
  if (originalApiUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = originalApiUrl;
  if (tempRoot) fs.rmSync(tempRoot, { recursive: true, force: true });
});

const uuid = (number) => `824d4055-f082-4a23-9c90-af603341c${String(number).padStart(4, '0')}`;

function session(id, { courseName = 'Computer Fundamentals', startTime, status = 'SCHEDULED' } = {}) {
  const start = startTime ?? new Date(2026, 10, 30, 9).toISOString();
  return {
    id: uuid(id),
    title: `Session ${id}`,
    courseName,
    jobRole: null,
    trainerName: null,
    startTime: start,
    endTime: new Date(new Date(start).getTime() + 60 * 60 * 1000).toISOString(),
    status,
    classroomId: 'e1b2a0c9-2340-4c97-a0e0-1324bde73542',
    createdAt: start,
    updatedAt: start,
  };
}

test('weekly activity counts real session starts in the current Monday-to-Sunday week and keeps zero days', () => {
  const now = new Date(2026, 10, 30, 12);
  const rows = [
    session(1, { courseName: 'Computer Fundamentals', startTime: new Date(2026, 10, 30, 9).toISOString(), status: 'COMPLETED' }),
    session(2, { courseName: 'Web Development', startTime: new Date(2026, 11, 1, 10).toISOString(), status: 'IN_PROGRESS' }),
    session(3, { courseName: 'Web Development', startTime: new Date(2026, 11, 3, 14).toISOString(), status: 'SCHEDULED' }),
    session(4, { courseName: 'Digital Literacy', startTime: new Date(2026, 11, 6, 10).toISOString(), status: 'CANCELLED' }),
    session(5, { courseName: 'Computer Fundamentals', startTime: new Date(2026, 10, 29, 10).toISOString(), status: 'COMPLETED' }),
    session(6, { courseName: 'Outside week', startTime: new Date(2026, 11, 7, 9).toISOString(), status: 'SCHEDULED' }),
  ];

  const metrics = dashboardMetrics.getDashboardMetrics(rows, now);
  assert.deepEqual(metrics.weeklyActivity.map((day) => day.count), [1, 1, 0, 1, 0, 0, 1]);
  assert.equal(metrics.weeklyActivity.length, 7);
  assert.equal(metrics.weeklyActivity[0].isToday, true);
  assert.equal(metrics.totalSessions, 6);
  assert.equal(metrics.completedSessions, 2);
  assert.equal(metrics.activeSessions, 1);
  assert.equal(metrics.upcomingSessions, 2);
});

test('course distribution groups API sessions and recent sessions use records, not fabricated events', () => {
  const now = new Date(2026, 10, 30, 12);
  const rows = [
    session(11, { courseName: 'Web Development', startTime: new Date(2026, 10, 29, 9).toISOString(), status: 'COMPLETED' }),
    session(12, { courseName: 'Web Development', startTime: new Date(2026, 10, 30, 11).toISOString(), status: 'IN_PROGRESS' }),
    session(13, { courseName: 'Digital Literacy', startTime: new Date(2026, 11, 1, 9).toISOString(), status: 'SCHEDULED' }),
  ];
  const metrics = dashboardMetrics.getDashboardMetrics(rows, now);
  assert.deepEqual(metrics.courseDistribution, [
    { courseName: 'Web Development', count: 2 },
    { courseName: 'Digital Literacy', count: 1 },
  ]);
  assert.equal(metrics.recentHeading, 'Recent sessions');
  assert.deepEqual(metrics.recentSessions.map((row) => row.id), [rows[1].id, rows[0].id]);
});

test('empty session data returns a complete zero-filled week and empty course distribution', () => {
  const metrics = dashboardMetrics.getDashboardMetrics([], new Date(2026, 10, 30, 12));
  assert.equal(metrics.weeklyActivity.length, 7);
  assert.ok(metrics.weeklyActivity.every((day) => day.count === 0));
  assert.deepEqual(metrics.courseDistribution, []);
  assert.equal(metrics.totalSessions, 0);
  assert.equal(metrics.upcomingSessions, 0);
  assert.equal(metrics.recentHeading, 'Upcoming sessions');
});

test('classroom total uses the authenticated classroom endpoint and rejects malformed responses', async () => {
  let request;
  global.fetch = async (url, options) => {
    request = { url, options };
    return new Response(JSON.stringify({ success: true, message: 'ok', data: [{
      id: '824d4055-f082-4a23-9c90-af603341c111',
      name: 'Demo Classroom 202',
      roomNumber: '202',
      capacity: 30,
      description: 'Demo room',
      institutionId: '824d4055-f082-4a23-9c90-af603341c222',
      createdAt: '2026-11-30T00:00:00.000Z',
      updatedAt: '2026-11-30T00:00:00.000Z',
    }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const rows = await classroomsApi.getClassrooms('classroom-test-token');
  assert.equal(rows.length, 1);
  assert.equal(rows[0].name, 'Demo Classroom 202');
  assert.equal(request.url, 'http://127.0.0.1:5050/api/classrooms');
  assert.equal(request.options.headers.Authorization, 'Bearer classroom-test-token');

  global.fetch = async () => new Response(JSON.stringify({ success: true, data: [{ id: 'bad' }] }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
  await assert.rejects(classroomsApi.getClassrooms('classroom-test-token'), (error) => error.kind === 'invalid-response');
});
