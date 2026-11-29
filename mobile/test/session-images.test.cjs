const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { after, before, test } = require('node:test');
const ts = require('typescript');

let tempRoot;
let apiClient;
let imagesApi;
let pickerCore;
let validation;
let workflow;
let permissions;
let originalFetch;
let originalFormData;
let originalXMLHttpRequest;
let originalFileReader;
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
  originalFormData = global.FormData;
  originalXMLHttpRequest = global.XMLHttpRequest;
  originalFileReader = global.FileReader;
  originalApiUrl = process.env.EXPO_PUBLIC_API_URL;
  process.env.EXPO_PUBLIC_API_URL = 'http://127.0.0.1:5050/api';
  tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'classroom-monitor-images-test-'));
  compile('types/domain.ts', 'src/types/domain.js');
  apiClient = compile('services/apiClient.ts', 'src/services/apiClient.js');
  validation = compile('services/imageValidation.ts', 'src/services/imageValidation.js');
  imagesApi = compile('services/imagesApi.ts', 'src/services/imagesApi.js');
  pickerCore = compile('services/imagePickerCore.ts', 'src/services/imagePickerCore.js');
  permissions = compile('services/imagePermissions.ts', 'src/services/imagePermissions.js');
  workflow = compile('services/imageUploadWorkflow.ts', 'src/services/imageUploadWorkflow.js');
});

after(() => {
  global.fetch = originalFetch;
  global.FormData = originalFormData;
  global.XMLHttpRequest = originalXMLHttpRequest;
  global.FileReader = originalFileReader;
  if (originalApiUrl === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = originalApiUrl;
  if (tempRoot) fs.rmSync(tempRoot, { recursive: true, force: true });
});

const sessionId = '824d4055-f082-4a23-9c90-af603341c999';
const imageId = 'f991669b-e71f-49d6-917c-72e35a2d43b4';
const asset = {
  uri: 'file:///temporary/captured-photo.jpeg',
  fileName: 'captured-photo.jpeg',
  mimeType: 'image/jpeg',
  fileSize: 2048,
  width: 1000,
  height: 800,
};
const imageRecord = {
  id: imageId,
  originalName: 'captured-photo.jpg',
  mimeType: 'image/jpeg',
  fileSizeBytes: 2048,
  uploadedAt: '2026-11-29T09:00:00.000Z',
  sessionId,
};

test('camera and gallery request permissions only when used; denial and cancellation are graceful', async () => {
  const calls = [];
  let cameraGranted = false;
  const picker = pickerCore.createImagePicker({
    requestCameraPermissionsAsync: async () => { calls.push('camera-permission'); return { granted: cameraGranted }; },
    requestMediaLibraryPermissionsAsync: async () => { calls.push('gallery-permission'); return { granted: true }; },
    launchCameraAsync: async () => { calls.push('camera-launch'); return { canceled: false, assets: [asset] }; },
    launchImageLibraryAsync: async () => { calls.push('gallery-launch'); return { canceled: true, assets: null }; },
  });
  assert.deepEqual(await picker.takePhoto(), { kind: 'permission-denied' });
  assert.deepEqual(calls, ['camera-permission']);
  assert.deepEqual(await picker.choosePhoto(), { kind: 'cancelled' });
  assert.deepEqual(calls, ['camera-permission', 'gallery-permission', 'gallery-launch']);
  cameraGranted = true;
  assert.deepEqual(await picker.takePhoto(), { kind: 'selected', asset });
});

test('picker reports unavailable camera hardware and picker failures safely', async () => {
  const picker = pickerCore.createImagePicker({
    requestCameraPermissionsAsync: async () => ({ granted: true }),
    requestMediaLibraryPermissionsAsync: async () => ({ granted: true }),
    launchCameraAsync: async () => { throw new Error('native camera error'); },
    launchImageLibraryAsync: async () => ({ canceled: false, assets: [] }),
  });
  assert.deepEqual(await picker.takePhoto(), { kind: 'unavailable' });
  assert.deepEqual(await picker.choosePhoto(), { kind: 'unavailable' });
});

test('image validation accepts supported formats and enforces file, metadata, and pixel limits', () => {
  for (const [mimeType, extension] of [['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/webp', 'webp']]) {
    const result = validation.validateImageAsset({ ...asset, fileName: `unsafe/path/photo.${extension}`, mimeType });
    assert.equal(result.valid, true);
    assert.equal(result.image.fileName, `photo.${extension}`);
  }
  assert.match(validation.validateImageAsset({ ...asset, mimeType: 'image/heic' }).message, /JPEG, PNG, or WebP/);
  assert.match(validation.validateImageAsset({ ...asset, fileSize: 10 * 1024 * 1024 + 1 }).message, /10 MiB/);
  assert.match(validation.validateImageAsset({ ...asset, width: 5000, height: 5000 }).message, /20 million/);
  assert.match(validation.validateImageAsset({ ...asset, uri: '' }).message, /no longer available/);
  assert.equal(validation.validateImageAsset({ ...asset, fileSize: undefined }).valid, true);
});

test('native multipart upload sends the image field and bearer auth while leaving boundary generation to XHR', async () => {
  class MockFormData {
    entries = [];
    append(...args) { this.entries.push(args); }
  }
  global.FormData = MockFormData;
  let request;
  let fetchCalls = 0;
  global.fetch = async () => { fetchCalls += 1; throw new Error('fetch must not encode a native URI file part'); };
  global.XMLHttpRequest = class MockXMLHttpRequest {
    headers = {};
    open(method, url) { this.method = method; this.url = url; }
    setRequestHeader(name, value) { this.headers[name] = value; }
    send(body) {
      request = { url: this.url, method: this.method, headers: this.headers, body };
      this.status = 201;
      this.responseText = JSON.stringify({ success: true, message: 'Image uploaded successfully', data: imageRecord });
      this.onload();
    }
  };
  const validated = validation.validateImageAsset(asset).image;
  assert.deepEqual(await imagesApi.uploadSessionImage('private-token', sessionId, validated), imageRecord);
  assert.equal(request.url, `http://127.0.0.1:5050/api/sessions/${sessionId}/images`);
  assert.equal(request.method, 'POST');
  assert.equal(request.headers.Authorization, 'Bearer private-token');
  assert.equal(request.headers.Accept, 'application/json');
  assert.equal(request.headers['Content-Type'], undefined, 'XHR supplies the multipart boundary');
  assert.deepEqual(request.body.entries, [['image', { uri: asset.uri, name: 'captured-photo.jpg', type: 'image/jpeg' }]]);
  assert.equal(fetchCalls, 0, 'native file URI multipart uploads bypass Expo SDK 58 fetch conversion');
});

test('upload reports expired, forbidden, and network failures without exposing internals', async () => {
  let clearedCredentials = 0;
  global.XMLHttpRequest = class MockXMLHttpRequest {
    open() {}
    setRequestHeader() {}
    send() { this.status = 401; this.responseText = JSON.stringify({ message: 'Expired token' }); this.onload(); }
  };
  await assert.rejects(
    imagesApi.uploadSessionImage('private-token', sessionId, validation.validateImageAsset(asset).image, () => { clearedCredentials += 1; }),
    (error) => error.status === 401,
  );
  assert.equal(clearedCredentials, 1);
  global.XMLHttpRequest = class MockXMLHttpRequest {
    open() {}
    setRequestHeader() {}
    send() { this.status = 403; this.responseText = JSON.stringify({ message: 'Access denied' }); this.onload(); }
  };
  await assert.rejects(imagesApi.uploadSessionImage('token', sessionId, validation.validateImageAsset(asset).image), (error) => error.status === 403);
  global.XMLHttpRequest = class MockXMLHttpRequest {
    open() {}
    setRequestHeader() {}
    send() { this.onerror(); }
  };
  await assert.rejects(imagesApi.uploadSessionImage('token', sessionId, validation.validateImageAsset(asset).image), (error) => {
    assert.equal(error.kind, 'network');
    assert.doesNotMatch(error.message, /private\/path/);
    assert.match(error.diagnosticMessage, /^Error:/);
    assert.doesNotMatch(error.diagnosticMessage, /private\/path/);
    return true;
  });
});

test('native transport diagnostics retain the cause while redacting media URIs, paths, URLs, and credentials', async () => {
  const detail = apiClient.safeTransportDiagnostic(new TypeError(
    'Request for content://provider/private/item?token=secret failed at /data/user/0/app/cache/photo.jpg using Bearer jwt-secret',
  ));
  assert.match(detail, /^TypeError:/);
  assert.doesNotMatch(detail, /content:\/\/|secret|jwt-secret|\/data\/user|private-token/);
  assert.match(detail, /\[local-media-uri\]/);
  assert.match(detail, /\[local-path\]/);
});

test('upload failures distinguish validation, authentication, missing session, size, server, and network errors', () => {
  const message = workflow.imageUploadErrorMessage;
  assert.match(message(new apiClient.ApiError('Invalid image content', 'http', 400)), /Invalid image content/);
  assert.match(message(new apiClient.ApiError('Expired', 'unauthorized', 401)), /sign-in expired/i);
  assert.match(message(new apiClient.ApiError('Forbidden', 'http', 403)), /not allowed/i);
  assert.match(message(new apiClient.ApiError('Not found', 'http', 404)), /session is no longer available/i);
  assert.match(message(new apiClient.ApiError('Too large', 'http', 413)), /10 MiB/);
  assert.match(message(new apiClient.ApiError('unprocessable', 'http', 422)), /unprocessable/);
  assert.match(message(new apiClient.ApiError('internal', 'http', 500)), /server received the upload.*HTTP 500/i);
  assert.match(message(new apiClient.ApiError('network', 'network', null, 'TypeError: Network request failed')), /Could not reach the server/);
});

test('upload lifecycle validates, prevents duplicate submissions, retries, and refreshes image list after success', async () => {
  let resolveUpload;
  let uploadCalls = 0;
  let refreshCalls = 0;
  const states = [];
  const manager = workflow.createImageUploadWorkflow({
    upload: async () => {
      uploadCalls += 1;
      if (uploadCalls === 1) return await new Promise((resolve) => { resolveUpload = resolve; });
      return imageRecord;
    },
    onState: (state) => states.push(state.status),
    onUploaded: async () => { refreshCalls += 1; },
  });
  const first = manager.submit(asset, sessionId, 'token');
  assert.equal(await manager.submit(asset, sessionId, 'token'), null);
  assert.equal(uploadCalls, 1);
  resolveUpload(imageRecord);
  assert.deepEqual(await first, imageRecord);
  assert.deepEqual(states, ['validating', 'uploading', 'uploaded']);
  assert.equal(refreshCalls, 1);

  const retryStates = [];
  let attempts = 0;
  const retryManager = workflow.createImageUploadWorkflow({
    upload: async () => { attempts += 1; if (attempts === 1) throw new apiClient.ApiError('server', 'http', 500); return imageRecord; },
    onState: (state) => retryStates.push(state.status),
  });
  assert.equal(await retryManager.submit(asset, sessionId, 'token'), null);
  assert.deepEqual(retryStates.slice(0, 3), ['validating', 'uploading', 'failed']);
  assert.deepEqual(await retryManager.submit(asset, sessionId, 'token'), imageRecord);
  assert.deepEqual(retryStates.slice(3), ['validating', 'uploading', 'uploaded']);
});

test('missing temporary URI fails before upload and role policy matches backend upload roles', async () => {
  let uploadCalls = 0;
  let finalState;
  const manager = workflow.createImageUploadWorkflow({
    upload: async () => { uploadCalls += 1; return imageRecord; },
    onState: (state) => { finalState = state; },
  });
  assert.equal(await manager.submit({ ...asset, uri: '' }, sessionId, 'token'), null);
  assert.equal(uploadCalls, 0);
  assert.equal(finalState.status, 'failed');
  assert.match(finalState.message, /select it again/i);

  assert.equal(permissions.canUploadSessionImages({ id: 'u', fullName: 'Admin', email: 'a@example.com', role: 'ADMIN', institutionId: null }), true);
  assert.equal(permissions.canUploadSessionImages({ id: 'u', fullName: 'Manager', email: 'm@example.com', role: 'INSTITUTION_MANAGER', institutionId: sessionId }), true);
  assert.equal(permissions.canUploadSessionImages({ id: 'u', fullName: 'Manager', email: 'm@example.com', role: 'INSTITUTION_MANAGER', institutionId: null }), false);
  assert.equal(permissions.canUploadSessionImages({ id: 'u', fullName: 'Monitor', email: 'r@example.com', role: 'MONITOR', institutionId: sessionId }), false);
});

test('session image retrieval uses scoped list contract and protected file URL', async () => {
  let request;
  global.fetch = async (url, options) => {
    request = { url, options };
    return new Response(JSON.stringify({ success: true, message: 'Images retrieved successfully', data: [imageRecord] }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };
  assert.deepEqual(await imagesApi.getSessionImages('private-token', sessionId), [imageRecord]);
  assert.equal(request.url, `http://127.0.0.1:5050/api/sessions/${sessionId}/images`);
  assert.equal(request.options.headers.Authorization, 'Bearer private-token');
  assert.equal(imagesApi.getImageFileUrl(imageId), `http://127.0.0.1:5050/api/images/${imageId}/file`);
  global.fetch = async () => new Response(JSON.stringify({ success: true, data: [{ ...imageRecord, sessionId: imageId }] }), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  });
  await assert.rejects(imagesApi.getSessionImages('token', sessionId), (error) => error.kind === 'invalid-response');
});

test('private image preview downloads with bearer auth and converts verified image bytes for native Image', async () => {
  const requests = [];
  global.FileReader = class {
    readAsDataURL(blob) {
      // RN Android's native FileReader falls back to application/octet-stream when
      // the response Blob has no MIME metadata; the server response header is verified.
      this.result = `data:application/octet-stream;base64,dGVzdA==`;
      this.onload();
    }
  };
  global.XMLHttpRequest = class {
    headers = {};
    status = 200;
    response = new Blob(['image-bytes'], { type: 'image/jpeg' });
    open(method, url) { this.method = method; this.url = url; }
    setRequestHeader(name, value) { this.headers[name] = value; }
    getResponseHeader(name) { return name.toLowerCase() === 'content-type' ? 'image/jpeg' : null; }
    send() { requests.push(this); this.onload(); }
  };

  assert.equal(await imagesApi.getSessionImagePreview('private-token', imageRecord), 'data:image/jpeg;base64,dGVzdA==');
  assert.equal(requests[0].method, 'GET');
  assert.equal(requests[0].url, `http://127.0.0.1:5050/api/images/${imageId}/file`);
  assert.equal(requests[0].headers.Authorization, 'Bearer private-token');
  assert.equal(requests[0].headers.Accept, 'image/jpeg');
  assert.equal(requests[0].url.includes('token'), false);
  assert.equal(requests[0].responseType, 'blob');
  assert.equal(apiClient.normalizeImageDataUri('data:application/octet-stream;base64,dGVzdA==', 'image/jpeg'), 'data:image/jpeg;base64,dGVzdA==');
  assert.equal(apiClient.normalizeImageDataUri('data:image/png;base64,dGVzdA==', 'image/jpeg'), null);
  assert.equal(apiClient.normalizeImageDataUri('not-a-data-uri', 'image/jpeg'), null);

  const renderError = imagesApi.createImageRenderError('Unable to decode data:image/jpeg;base64,aGVsbG8= from https://private.example/path?token=secret');
  assert.equal(renderError.diagnosticStage, 'native-image-render');
  assert.equal(renderError.status, 200);
  assert.doesNotMatch(renderError.diagnosticMessage, /data:image|aGVsbG8|private\.example|secret/);
});

test('private image preview reports HTTP and response decoding stages safely', async () => {
  let signOutCalls = 0;
  global.XMLHttpRequest = class {
    headers = {};
    status = 401;
    response = null;
    open() {}
    setRequestHeader() {}
    getResponseHeader() { return null; }
    send() { this.onload(); }
  };
  await assert.rejects(imagesApi.getSessionImagePreview('expired', imageRecord, () => { signOutCalls += 1; }), (error) => {
    assert.equal(error.status, 401);
    assert.equal(error.diagnosticStage, 'http-response');
    assert.equal(error.diagnosticMessage, 'HTTP 401');
    return true;
  });
  assert.equal(signOutCalls, 1);

  for (const status of [403, 404]) {
    global.XMLHttpRequest = class {
      headers = {};
      response = null;
      open() {}
      setRequestHeader() {}
      getResponseHeader() { return null; }
      send() { this.status = status; this.onload(); }
    };
    await assert.rejects(imagesApi.getSessionImagePreview('token', imageRecord), (error) => error.status === status);
  }

  global.XMLHttpRequest = class {
    status = 200;
    response = new Blob(['bytes'], { type: 'image/jpeg' });
    open() {}
    setRequestHeader() {}
    getResponseHeader() { return 'image/jpeg'; }
    send() { this.onload(); }
  };
  global.FileReader = class {
    error = new Error('decoder failed for data:image/jpeg;base64,aGVsbG8= at /data/user/0/app/photo.jpg');
    readAsDataURL() { this.onerror(); }
  };
  await assert.rejects(imagesApi.getSessionImagePreview('token', imageRecord), (error) => {
    assert.equal(error.status, 200);
    assert.equal(error.diagnosticStage, 'response-decode');
    assert.doesNotMatch(error.diagnosticMessage, /data:image|aGVsbG8|\/data\/user/);
    return true;
  });

  global.XMLHttpRequest = class {
    status = 200;
    response = new Blob(['bytes'], { type: 'image/jpeg' });
    open() {}
    setRequestHeader() {}
    getResponseHeader() { return 'image/jpeg'; }
    send() { this.onload(); }
  };
  global.FileReader = class {
    readAsDataURL() { this.result = 'data:image/jpeg;base64,@@@'; this.onload(); }
  };
  await assert.rejects(imagesApi.getSessionImagePreview('token', imageRecord), (error) => {
    assert.equal(error.diagnosticStage, 'data-uri-construction');
    return true;
  });

  for (const { type, size } of [
    { type: 'text/html', size: 12 },
    { type: 'image/jpeg', size: 10 * 1024 * 1024 + 1 },
  ]) {
    global.XMLHttpRequest = class {
      status = 200;
      response = { size, type };
      open() {}
      setRequestHeader() {}
      getResponseHeader() { return type; }
      send() { this.onload(); }
    };
    await assert.rejects(imagesApi.getSessionImagePreview('token', imageRecord), (error) => error.kind === 'invalid-response');
  }
});
