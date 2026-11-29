const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, before, test } = require('node:test');
const ts = require('typescript');

let tempRoot;
let apiClient;
let analysesApi;
let polling;
let requestGate;
let presentation;
let domain;
let originalFetch;
let originalApiUrl;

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
  originalFetch = global.fetch;
  originalApiUrl = process.env.EXPO_PUBLIC_API_URL;
  process.env.EXPO_PUBLIC_API_URL = 'http://127.0.0.1:5050/api';
  tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'classroom-monitor-analysis-test-'));
  domain = compile('types/domain.ts', 'src/types/domain.js');
  apiClient = compile('services/apiClient.ts', 'src/services/apiClient.js');
  analysesApi = compile('services/analysesApi.ts', 'src/services/analysesApi.js');
  polling = compile('services/analysisPolling.ts', 'src/services/analysisPolling.js');
  requestGate = compile('services/analysisRequestGate.ts', 'src/services/analysisRequestGate.js');
  presentation = compile('services/analysisPresentation.ts', 'src/services/analysisPresentation.js');
});

after(() => {
  global.fetch = originalFetch;
  if (originalApiUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = originalApiUrl;
  if (tempRoot) fs.rmSync(tempRoot, { recursive: true, force: true });
});

const sessionId = '824d4055-f082-4a23-9c90-af603341c999';
const imageId = 'f991669b-e71f-49d6-917c-72e35a2d43b4';
const analysisId = '0a6cf4d9-9ec5-4f70-908e-c1a53c5d03ce';
const image = {
  id: imageId,
  originalName: 'classroom.jpg',
  mimeType: 'image/jpeg',
  fileSizeBytes: 2048,
  uploadedAt: '2026-11-29T09:00:00.000Z',
  sessionId,
};
const analysis = {
  id: analysisId,
  status: 'PENDING',
  peopleCount: null,
  imageQualityScore: null,
  results: null,
  summary: null,
  errorMessage: null,
  createdAt: '2026-11-29T09:00:00.000Z',
  completedAt: null,
  imageId,
  image,
};

test('analysis list and request use real API contracts and retain only session IDs', async () => {
  const calls = [];
  global.fetch = async (url, options) => {
    calls.push({ url, options });
    return new Response(JSON.stringify({ success: true, message: 'ok', data: [analysis] }), {
      status: options.method === 'POST' ? 202 : 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  assert.deepEqual(await analysesApi.getSessionAnalyses('secret-token', sessionId), [analysis]);
  assert.equal(calls[0].url, `http://127.0.0.1:5050/api/sessions/${sessionId}/analyses`);
  assert.equal(calls[0].options.headers.Authorization, 'Bearer secret-token');
  assert.deepEqual(await analysesApi.requestSessionAnalyses('secret-token', sessionId, [imageId]), [analysis]);
  assert.equal(calls[1].options.method, 'POST');
  assert.deepEqual(JSON.parse(calls[1].options.body), { imageIds: [imageId] });
  assert.equal(calls[1].options.headers['Content-Type'], 'application/json');
});

test('empty analysis list, completed results, failed states, and malformed results are represented honestly', async () => {
  global.fetch = async () => new Response(JSON.stringify({ success: true, message: 'ok', data: [] }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
  assert.deepEqual(await analysesApi.getSessionAnalyses('token', sessionId), []);
  const completed = { ...analysis, status: 'COMPLETED', peopleCount: 4, summary: 'Four people detected.', completedAt: '2026-11-29T10:00:00.000Z' };
  const failed = { ...analysis, status: 'FAILED', errorMessage: 'No computer-vision processor is configured. No analysis results were generated.', completedAt: '2026-11-29T10:00:00.000Z' };
  assert.equal(domain.isSessionAnalysis(completed), true);
  assert.equal(domain.isSessionAnalysis(failed), true);
  assert.equal(domain.isSessionAnalysis({ ...analysis, status: 'RUNNING' }), false);
  assert.equal(domain.isSessionAnalysis({ ...analysis, image: { ...image, sessionId: analysisId } }), true);

  global.fetch = async () => new Response(JSON.stringify({ success: true, data: [{ ...analysis, image: { ...image, sessionId: analysisId } }] }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
  await assert.rejects(analysesApi.getSessionAnalyses('token', sessionId), (error) => error.kind === 'invalid-response');
});

test('analysis view distinguishes loading, empty, failed, completed, stale, and denied states', () => {
  const currentError = null;
  assert.equal(presentation.getAnalysisPresentationState({ loading: true, analyses: [], error: null }), 'loading');
  assert.equal(presentation.getAnalysisPresentationState({ loading: false, analyses: [], error: null }), 'empty');
  assert.equal(presentation.getAnalysisPresentationState({ loading: false, analyses: [analysis], error: null }), 'current');
  assert.equal(presentation.getAnalysisPresentationState({ loading: false, analyses: [{ ...analysis, status: 'FAILED' }], error: currentError }), 'current');
  assert.equal(presentation.getAnalysisPresentationState({ loading: false, analyses: [{ ...analysis, status: 'COMPLETED' }], error: null }), 'current');
  assert.equal(presentation.getAnalysisPresentationState({ loading: false, analyses: [analysis], error: new apiClient.ApiError('offline', 'network') }), 'stale');
  assert.equal(presentation.getAnalysisPresentationState({ loading: false, analyses: [analysis], error: new apiClient.ApiError('denied', 'http', 403) }), 'unavailable');
});

test('analysis errors distinguish unavailable computer vision from a genuinely missing session', () => {
  const unavailable = 'No computer-vision processor is configured. No analysis results were generated.';
  assert.equal(presentation.getAnalysisErrorMessage(500, 'http', unavailable), presentation.processorUnavailableNotice);
  assert.equal(presentation.getAnalysisStatusMessage(unavailable), presentation.processorUnavailableNotice);
  assert.equal(presentation.getAnalysisErrorMessage(404, 'http', 'Route not found'), presentation.processorUnavailableNotice);
  assert.equal(presentation.getAnalysisErrorMessage(404, 'http', 'Training session not found'), 'This session or analysis is no longer available.');
  assert.equal(presentation.getAnalysisErrorMessage(403, 'http', 'Denied'), 'Your account does not have access to session analysis.');
});

test('unconfigured processor hides request and retry actions and produces one explanatory notice', () => {
  const unavailable = presentation.processorUnavailableMessage;
  const configurationError = new apiClient.ApiError(unavailable, 'http', 500);
  const unavailableAnalysis = { ...analysis, status: 'FAILED', errorMessage: unavailable };
  assert.equal(presentation.hasProcessorUnavailableState({ analyses: [unavailableAnalysis], error: null, requestError: null }), true);
  const controls = presentation.getAnalysisActionVisibility({
    canRequest: true,
    processorUnavailable: true,
    error: configurationError,
    requestError: configurationError,
  });
  assert.deepEqual(controls, { showRequest: false, showAnalysisRetry: false, showStatusRetry: false });
  assert.match(presentation.processorUnavailableNotice, /will become available when a computer-vision processor is configured/i);
  assert.equal(presentation.getAnalysisStatusMessage(unavailable), presentation.processorUnavailableNotice);
});

test('network and missing-session states remain distinct and only recoverable failures show retry', () => {
  const networkError = new apiClient.ApiError('offline', 'network');
  const networkControls = presentation.getAnalysisActionVisibility({
    canRequest: true, processorUnavailable: false, error: networkError, requestError: null,
  });
  assert.deepEqual(networkControls, { showRequest: true, showAnalysisRetry: true, showStatusRetry: true });

  const missingSession = new apiClient.ApiError('Training session not found', 'http', 404);
  assert.equal(presentation.hasProcessorUnavailableState({ analyses: [], error: missingSession, requestError: null }), false);
  assert.deepEqual(presentation.getAnalysisActionVisibility({
    canRequest: true, processorUnavailable: false, error: missingSession, requestError: null,
  }), { showRequest: false, showAnalysisRetry: false, showStatusRetry: false });
  assert.match(presentation.getAnalysisErrorMessage(404, 'http', missingSession.message), /no longer available/);
});

test('analysis API handles unauthorized, forbidden, missing, and network errors', async () => {
  for (const status of [401, 403, 404]) {
    global.fetch = async () => new Response(JSON.stringify({ success: false, message: 'Denied' }), { status });
    await assert.rejects(analysesApi.getSessionAnalyses('token', sessionId), (error) => error.status === status);
  }
  global.fetch = async () => { throw new Error('/internal/server/path'); };
  await assert.rejects(analysesApi.getSessionAnalyses('token', sessionId), (error) => {
    assert.equal(error.kind, 'network');
    assert.doesNotMatch(error.message, /internal\/server/);
    return true;
  });
});

test('analysis request gate prevents repeated submission and releases after failures', async () => {
  const gate = requestGate.createAnalysisRequestGate();
  let resolveRequest;
  let requests = 0;
  const first = gate.run(async () => {
    requests += 1;
    await new Promise((resolve) => { resolveRequest = resolve; });
    return true;
  });
  assert.equal(await gate.run(async () => { requests += 1; return true; }), false);
  assert.equal(requests, 1);
  resolveRequest();
  assert.equal(await first, true);
  assert.equal(await gate.run(async () => { requests += 1; return false; }), false);
  assert.equal(requests, 2);
});

test('analysis polling runs only while active and is cleaned up when the screen/app is inactive', () => {
  const calls = [];
  let timerId = 0;
  const timers = new Map();
  const poller = polling.createAnalysisPoller({
    poll: () => calls.push('poll'),
    schedule: (callback, delay) => {
      const id = ++timerId;
      timers.set(id, { callback, delay });
      calls.push(`start:${id}`);
      return id;
    },
    cancel: (id) => { timers.delete(id); calls.push(`stop:${id}`); },
  });
  poller.setEnabled(false);
  assert.equal(timers.size, 0);
  poller.setEnabled(true);
  poller.setEnabled(true);
  assert.equal(timers.size, 1);
  assert.equal([...timers.values()][0].delay, 5000);
  [...timers.values()][0].callback();
  assert.deepEqual(calls, ['start:1', 'poll']);
  poller.setEnabled(false);
  assert.equal(timers.size, 0);
  poller.setEnabled(true);
  poller.dispose();
  poller.setEnabled(true);
  assert.equal(timers.size, 0);
});
