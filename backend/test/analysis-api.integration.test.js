const assert = require('node:assert/strict')
const { randomUUID } = require('node:crypto')
const { once } = require('node:events')
const jwt = require('jsonwebtoken')
const { test } = require('node:test')
const prisma = require('../src/db')
const { getJwtSecret } = require('../src/services/jwt')

const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds))

async function databaseCounts() {
  const [institutions, users, classrooms, sessions, images, analyses] = await Promise.all([
    prisma.institution.count(),
    prisma.user.count(),
    prisma.classroom.count(),
    prisma.trainingSession.count(),
    prisma.image.count(),
    prisma.analysis.count(),
  ])
  return { institutions, users, classrooms, sessions, images, analyses }
}

function createTestToken(userId, role = 'MONITOR') {
  return jwt.sign({ userId, role, institutionId: null }, getJwtSecret(), {
    algorithm: 'HS256',
    expiresIn: '5m',
  })
}

async function jsonRequest(baseUrl, pathname, { token, method = 'GET', body } = {}) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    method,
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  })
  let payload
  try { payload = await response.json() } catch { payload = null }
  return { response, payload }
}

async function waitForFailedAnalysis(baseUrl, token, sessionId, analysisId) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const { payload } = await jsonRequest(baseUrl, `/api/sessions/${sessionId}/analyses`, { token })
    const analysis = payload?.data?.find((entry) => entry.id === analysisId)
    if (analysis?.status === 'FAILED') return analysis
    await sleep(25)
  }
  throw new Error('Analysis did not reach a terminal state within the integration-test window')
}

test('analysis HTTP APIs enforce roles and institution scope, prevent duplicate active jobs, and persist honest failures', { timeout: 30000 }, async (t) => {
  const baseline = await databaseCounts().catch(() => null)
  if (!baseline) {
    t.skip('PostgreSQL is not available for analysis API integration testing')
    return
  }

  const previousNodeEnv = process.env.NODE_ENV
  process.env.NODE_ENV = 'development'
  const app = require('../src/app')
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const baseUrl = `http://127.0.0.1:${server.address().port}`
  const suffix = randomUUID()
  const created = { institutions: [], users: [], classrooms: [], sessions: [], images: [], analyses: [] }
  let failure

  try {
    const institutionA = await prisma.institution.create({ data: { name: 'Temporary Analysis A', code: `TSTA-${suffix}` } })
    created.institutions.push(institutionA.id)
    const institutionB = await prisma.institution.create({ data: { name: 'Temporary Analysis B', code: `TSTB-${suffix}` } })
    created.institutions.push(institutionB.id)

    async function createUser(name, role, institutionId = null) {
      const user = await prisma.user.create({
        data: {
          fullName: name,
          email: `${name.toLowerCase().replace(/\s+/g, '-')}-${suffix}@example.test`,
          passwordHash: 'integration-test-only-not-a-credential',
          role,
          institutionId,
        },
      })
      created.users.push(user.id)
      return user
    }
    const admin = await createUser('Analysis Admin', 'ADMIN')
    const managerA = await createUser('Analysis Manager A', 'INSTITUTION_MANAGER', institutionA.id)
    const managerB = await createUser('Analysis Manager B', 'INSTITUTION_MANAGER', institutionB.id)
    const unassignedManager = await createUser('Analysis Manager Unassigned', 'INSTITUTION_MANAGER')
    const monitor = await createUser('Analysis Monitor', 'MONITOR', institutionA.id)

    async function createClassroom(name, institutionId) {
      const classroom = await prisma.classroom.create({ data: { name, institutionId } })
      created.classrooms.push(classroom.id)
      return classroom
    }
    const classroomA = await createClassroom('Temporary Analysis Room A', institutionA.id)
    const classroomB = await createClassroom('Temporary Analysis Room B', institutionB.id)

    async function createSession(title, classroomId) {
      const session = await prisma.trainingSession.create({
        data: {
          title,
          courseName: title,
          startTime: new Date('2026-11-29T09:00:00.000Z'),
          endTime: new Date('2026-11-29T10:00:00.000Z'),
          classroomId,
        },
      })
      created.sessions.push(session.id)
      return session
    }
    const sessionA = await createSession('Temporary Session A', classroomA.id)
    const sessionB = await createSession('Temporary Session B', classroomB.id)
    const emptySession = await createSession('Temporary Session Without Images', classroomA.id)

    async function createImage(name, sessionId, uploadedById) {
      const image = await prisma.image.create({
        data: {
          originalName: name,
          storedName: `${randomUUID()}.jpg`,
          filePath: `/tmp/${randomUUID()}.jpg`,
          mimeType: 'image/jpeg',
          fileSizeBytes: 2048,
          sessionId,
          uploadedById,
        },
      })
      created.images.push(image.id)
      return image
    }
    const imageA = await createImage('Temporary A.jpg', sessionA.id, managerA.id)
    const imageB = await createImage('Temporary B.jpg', sessionB.id, managerB.id)
    const pending = await prisma.analysis.create({ data: { imageId: imageA.id } })
    created.analyses.push(pending.id)

    const adminToken = createTestToken(admin.id, 'ADMIN')
    const managerAToken = createTestToken(managerA.id, 'INSTITUTION_MANAGER')
    const managerBToken = createTestToken(managerB.id, 'INSTITUTION_MANAGER')
    const noInstitutionToken = createTestToken(unassignedManager.id, 'INSTITUTION_MANAGER')
    const monitorToken = createTestToken(monitor.id, 'MONITOR')
    const adminClaimedMonitorToken = createTestToken(monitor.id, 'ADMIN')

    let result = await jsonRequest(baseUrl, `/api/sessions/${sessionA.id}/analyses`, { method: 'POST', body: {} })
    assert.equal(result.response.status, 401, 'unauthenticated POST is denied')
    result = await jsonRequest(baseUrl, `/api/sessions/${sessionA.id}/analyses`, { method: 'POST', token: monitorToken, body: {} })
    assert.equal(result.response.status, 403, 'MONITOR cannot request analysis')
    result = await jsonRequest(baseUrl, `/api/sessions/${sessionA.id}/analyses`, { method: 'POST', token: adminClaimedMonitorToken, body: {} })
    assert.equal(result.response.status, 403, 'authorization uses the current database role, not the JWT role claim')
    result = await jsonRequest(baseUrl, `/api/sessions/${sessionA.id}/analyses`, { token: monitorToken })
    assert.equal(result.response.status, 403, 'MONITOR cannot read analysis results under session permissions')

    result = await jsonRequest(baseUrl, `/api/sessions/${sessionA.id}/analyses`, { method: 'POST', token: noInstitutionToken, body: {} })
    assert.equal(result.response.status, 403, 'unassigned manager receives 403')
    result = await jsonRequest(baseUrl, `/api/sessions/${sessionA.id}/analyses`, { token: noInstitutionToken })
    assert.equal(result.response.status, 403, 'unassigned manager cannot read analysis list')
    result = await jsonRequest(baseUrl, `/api/sessions/${sessionA.id}/analyses`, {})
    assert.equal(result.response.status, 401, 'unauthenticated analysis reads are denied')
    result = await jsonRequest(baseUrl, '/api/sessions/not-a-uuid/analyses', { method: 'POST', token: adminToken, body: {} })
    assert.equal(result.response.status, 400, 'invalid session ID is rejected')
    assert.equal(result.payload.error, undefined, 'development errors do not expose stack fields')
    result = await jsonRequest(baseUrl, `/api/sessions/${sessionA.id}/analyses`, { method: 'POST', token: adminToken, body: { imageIds: ['bad-id'] } })
    assert.equal(result.response.status, 400, 'invalid image IDs are rejected')
    result = await jsonRequest(baseUrl, `/api/sessions/${emptySession.id}/analyses`, { method: 'POST', token: adminToken, body: {} })
    assert.equal(result.response.status, 422, 'analysis without image evidence is rejected')

    const duplicateRequests = await Promise.all([
      jsonRequest(baseUrl, `/api/sessions/${sessionA.id}/analyses`, { method: 'POST', token: managerAToken, body: {} }),
      jsonRequest(baseUrl, `/api/sessions/${sessionA.id}/analyses`, { method: 'POST', token: managerAToken, body: {} }),
    ])
    assert.deepEqual(duplicateRequests.map((item) => item.response.status), [202, 202], 'authorized manager requests return accepted status')
    assert.ok(duplicateRequests.every((item) => item.payload.data.length === 1 && item.payload.data[0].id === pending.id), 'concurrent requests reuse the active analysis')
    assert.equal(await prisma.analysis.count({ where: { imageId: imageA.id } }), 1, 'no duplicate active analysis row is created')

    result = await jsonRequest(baseUrl, `/api/sessions/${sessionA.id}/analyses`, { token: managerBToken })
    assert.equal(result.response.status, 404, 'manager cannot list another institution session analyses')
    result = await jsonRequest(baseUrl, `/api/sessions/${sessionA.id}/analyses`, { method: 'POST', token: managerBToken, body: {} })
    assert.equal(result.response.status, 404, 'manager cannot request another institution session analyses')
    result = await jsonRequest(baseUrl, `/api/sessions/${sessionB.id}/analyses`, { token: managerAToken })
    assert.equal(result.response.status, 404, 'manager cannot read another institution analyses')

    result = await jsonRequest(baseUrl, `/api/sessions/${sessionB.id}/analyses`, { method: 'POST', token: managerBToken, body: { imageIds: [imageA.id] } })
    assert.equal(result.response.status, 404, 'image references from another session are denied')

    result = await jsonRequest(baseUrl, `/api/sessions/${sessionB.id}/analyses`, { method: 'POST', token: adminToken, body: {} })
    created.analyses.push(...(result.payload?.data ?? []).map((entry) => entry.id).filter((id) => !created.analyses.includes(id)))
    assert.equal(result.response.status, 202, 'ADMIN can request analysis across institutions')
    const acceptedAnalysis = result.payload.data.find((entry) => entry.imageId === imageB.id)
    assert.ok(acceptedAnalysis, 'new analysis is returned')
    assert.equal(acceptedAnalysis.status, 'PENDING', 'request does not claim processing is already complete')
    assert.equal('filePath' in acceptedAnalysis.image, false, 'API does not expose image storage paths')
    const failedAnalysis = await waitForFailedAnalysis(baseUrl, managerBToken, sessionB.id, acceptedAnalysis.id)
    assert.equal(failedAnalysis.errorMessage, 'No computer-vision processor is configured. No analysis results were generated.')
    assert.equal(failedAnalysis.peopleCount, null)
    assert.equal(failedAnalysis.results, null)

    result = await jsonRequest(baseUrl, `/api/analyses/${acceptedAnalysis.id}`, { token: managerBToken })
    assert.equal(result.response.status, 200, 'manager can retrieve an analysis within the assigned institution')
    result = await jsonRequest(baseUrl, `/api/analyses/${acceptedAnalysis.id}`, { token: managerAToken })
    assert.equal(result.response.status, 404, 'specific analysis is institution-scoped')
    result = await jsonRequest(baseUrl, '/api/analyses/not-a-uuid', { token: adminToken })
    assert.equal(result.response.status, 400, 'invalid analysis ID is rejected')

    result = await jsonRequest(baseUrl, `/api/sessions/${sessionB.id}/analyses`, { method: 'POST', token: adminToken, body: { imageIds: [imageB.id] } })
    created.analyses.push(...(result.payload?.data ?? []).map((entry) => entry.id).filter((id) => !created.analyses.includes(id)))
    assert.equal(result.response.status, 202, 'failed analyses can be retried as a new job')
    assert.ok(result.payload.data.some((entry) => entry.id !== acceptedAnalysis.id), 'retry gets a new analysis record')
  } catch (error) {
    failure = error
  } finally {
    try {
      if (created.analyses.length) await prisma.analysis.deleteMany({ where: { id: { in: created.analyses } } })
      if (created.images.length) await prisma.image.deleteMany({ where: { id: { in: created.images } } })
      if (created.sessions.length) await prisma.trainingSession.deleteMany({ where: { id: { in: created.sessions } } })
      if (created.classrooms.length) await prisma.classroom.deleteMany({ where: { id: { in: created.classrooms } } })
      if (created.users.length) await prisma.user.deleteMany({ where: { id: { in: created.users } } })
      if (created.institutions.length) await prisma.institution.deleteMany({ where: { id: { in: created.institutions } } })
      const afterCleanup = await databaseCounts()
      assert.deepEqual(afterCleanup, baseline, 'temporary integration records are fully removed')
    } catch (cleanupError) {
      failure ??= cleanupError
    }
    server.close()
    await once(server, 'close')
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = previousNodeEnv
    await prisma.$disconnect()
  }

  if (failure) throw failure
})
