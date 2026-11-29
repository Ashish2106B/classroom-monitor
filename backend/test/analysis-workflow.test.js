const assert = require('node:assert/strict')
const { test } = require('node:test')
const { UserRole } = require('../src/generated/prisma-cjs/enums.cjs')
const { createAnalysisProcessingService, PROCESSOR_UNAVAILABLE_MESSAGE } = require('../src/services/analysis-processing-core')
const { publicAnalysis } = require('../src/services/analysis-response')
const { getSessionAccessScope } = require('../src/services/session-access')
const { validateAnalysisId, validateAnalysisRequest } = require('../src/validators/analysis.validation')

const sessionId = '824d4055-f082-4a23-9c90-af603341c999'
const imageId = 'f991669b-e71f-49d6-917c-72e35a2d43b4'
const analysisId = '0a6cf4d9-9ec5-4f70-908e-c1a53c5d03ce'

function inMemoryAnalysisDb() {
  const record = {
    id: analysisId,
    status: 'PENDING',
    peopleCount: null,
    imageQualityScore: null,
    results: null,
    summary: null,
    errorMessage: null,
    completedAt: null,
    image: { id: imageId, filePath: '/private/test-only-image.jpg', mimeType: 'image/jpeg', fileSizeBytes: 2048 },
  }
  const transitions = []
  return {
    record,
    transitions,
    db: {
      analysis: {
        async updateMany({ where, data }) {
          if (record.id !== where.id || record.status !== where.status) return { count: 0 }
          Object.assign(record, data)
          transitions.push(record.status)
          return { count: 1 }
        },
        async findUnique() { return record },
      },
    },
  }
}

test('analysis IDs and optional image selections validate without accepting unrelated fields', () => {
  assert.equal(validateAnalysisId(analysisId), analysisId)
  assert.throws(() => validateAnalysisId('not-a-uuid'), (error) => error.status === 400)
  assert.equal(validateAnalysisRequest({}), null)
  assert.deepEqual(validateAnalysisRequest({ imageIds: [imageId] }), [imageId])
  assert.throws(() => validateAnalysisRequest({ imageIds: [] }), (error) => error.status === 400)
  assert.throws(() => validateAnalysisRequest({ imageIds: [imageId, imageId] }), /must not contain duplicates/)
  assert.throws(() => validateAnalysisRequest({ imageIds: ['bad-id'] }), (error) => error.status === 400)
  assert.throws(() => validateAnalysisRequest({ imageIds: [imageId], results: {} }), /Unsupported field/)
});

test('session access scopes preserve ADMIN, manager institution isolation, and MONITOR denial', () => {
  assert.deepEqual(getSessionAccessScope({ role: UserRole.ADMIN, institutionId: null }), {})
  assert.deepEqual(
    getSessionAccessScope({ role: UserRole.INSTITUTION_MANAGER, institutionId: sessionId }),
    { classroom: { institutionId: sessionId } },
  )
  assert.throws(() => getSessionAccessScope({ role: UserRole.INSTITUTION_MANAGER, institutionId: null }), (error) => error.status === 403)
  assert.throws(() => getSessionAccessScope({ role: UserRole.MONITOR, institutionId: sessionId }), (error) => error.status === 403)
});

test('without a configured CV processor, pending work transitions to FAILED without fabricated results', async () => {
  const { db, record, transitions } = inMemoryAnalysisDb()
  const service = createAnalysisProcessingService({ db, now: () => new Date('2026-11-29T10:00:00.000Z') })

  assert.equal(await service.process(analysisId), false)
  assert.deepEqual(transitions, ['PROCESSING', 'FAILED'])
  assert.equal(record.status, 'FAILED')
  assert.equal(record.errorMessage, PROCESSOR_UNAVAILABLE_MESSAGE)
  assert.equal(record.peopleCount, null)
  assert.equal(record.imageQualityScore, null)
  assert.equal(record.results, null)
  assert.equal(record.summary, null)
  assert.equal(record.completedAt.toISOString(), '2026-11-29T10:00:00.000Z')
});

test('a real processor boundary can complete with measured output and does not expose its internal image path', async () => {
  const { db, record } = inMemoryAnalysisDb()
  let receivedImagePath
  const service = createAnalysisProcessingService({
    db,
    processor: async ({ image }) => {
      receivedImagePath = image.filePath
      return { peopleCount: 3, results: { peopleCount: 3 }, summary: 'Three people detected; verify the image manually.' }
    },
    now: () => new Date('2026-11-29T10:00:00.000Z'),
  })

  assert.equal(await service.process(analysisId), true)
  assert.equal(record.status, 'COMPLETED')
  assert.equal(record.peopleCount, 3)
  assert.deepEqual(record.results, { peopleCount: 3 })
  assert.equal(record.summary, 'Three people detected; verify the image manually.')
  assert.equal(receivedImagePath, '/private/test-only-image.jpg')
  const safeResponse = publicAnalysis({
    ...record,
    createdAt: new Date('2026-11-29T09:00:00.000Z'),
    image: { id: imageId, originalName: 'image.jpg', mimeType: 'image/jpeg', fileSizeBytes: 2048, uploadedAt: new Date(), sessionId },
  })
  assert.doesNotMatch(JSON.stringify(safeResponse), /private\/test-only-image/)
});

test('processor exceptions persist a safe failure message and never expose stack details', async () => {
  const { db, record } = inMemoryAnalysisDb()
  const service = createAnalysisProcessingService({ db, processor: async () => { throw new Error('/private/path/model-stack'); } })

  assert.equal(await service.process(analysisId), false)
  assert.equal(record.status, 'FAILED')
  assert.match(record.errorMessage, /retry or request human review/)
  assert.doesNotMatch(record.errorMessage, /private\/path|model-stack/)
  const safeResponse = publicAnalysis({
    ...record,
    errorMessage: '/private/path/model-stack',
    createdAt: new Date(),
    image: { id: imageId, originalName: 'image.jpg', mimeType: 'image/jpeg', fileSizeBytes: 2048, uploadedAt: new Date(), sessionId },
  })
  assert.doesNotMatch(JSON.stringify(safeResponse), /private\/path|model-stack/)
});

test('completed result serialization removes storage paths and internal diagnostic fields', () => {
  const safeResponse = publicAnalysis({
    id: analysisId,
    status: 'COMPLETED',
    peopleCount: 2,
    imageQualityScore: null,
    results: {
      peopleCount: 2,
      evidence: [{ count: 2, imagePath: '/private/model/image.jpg' }],
      diagnostics: { stack: 'Error: failure at /private/model.js:1' },
    },
    summary: 'Observed two people; internal file /tmp/model/image.jpg',
    errorMessage: null,
    createdAt: new Date(),
    completedAt: new Date(),
    imageId,
    image: { id: imageId, originalName: 'image.jpg', mimeType: 'image/jpeg', fileSizeBytes: 2048, uploadedAt: new Date(), sessionId },
  })
  assert.deepEqual(safeResponse.results, { peopleCount: 2, evidence: [{ count: 2 }], diagnostics: {} })
  assert.equal(safeResponse.summary, null)
  assert.doesNotMatch(JSON.stringify(safeResponse), /\/private\/model|\/tmp\/model|stack/)
});

test('concurrent workers can claim a pending analysis only once', async () => {
  const { db, record, transitions } = inMemoryAnalysisDb()
  let processCalls = 0
  const service = createAnalysisProcessingService({
    db,
    processor: async () => {
      processCalls += 1
      await new Promise((resolve) => setImmediate(resolve))
      return { peopleCount: 1 }
    },
  })

  const results = await Promise.all([service.process(analysisId), service.process(analysisId)])
  assert.equal(results.filter(Boolean).length, 1)
  assert.equal(processCalls, 1)
  assert.deepEqual(transitions, ['PROCESSING', 'COMPLETED'])
  assert.equal(record.status, 'COMPLETED')
});
