const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const { randomUUID } = require('node:crypto')
const { once } = require('node:events')
const jwt = require('jsonwebtoken')
const sharp = require('sharp')
const { test } = require('node:test')
const prisma = require('../src/db')
const { getJwtSecret } = require('../src/services/jwt')
const { removeStoredFile } = require('../src/services/image-storage')

async function databaseCounts() {
  const [institutions, users, classrooms, sessions, images] = await Promise.all([
    prisma.institution.count(),
    prisma.user.count(),
    prisma.classroom.count(),
    prisma.trainingSession.count(),
    prisma.image.count(),
  ])
  return { institutions, users, classrooms, sessions, images }
}

test('authenticated image upload creates retrievable metadata and bytes through the real HTTP API', { timeout: 30000 }, async (t) => {
  const baseline = await databaseCounts().catch(() => null)
  if (!baseline) {
    t.skip('PostgreSQL is not available for image API integration testing')
    return
  }

  const previousNodeEnv = process.env.NODE_ENV
  process.env.NODE_ENV = 'development'
  const app = require('../src/app')
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const baseUrl = `http://127.0.0.1:${server.address().port}`
  const suffix = randomUUID()
  const created = { institutionId: null, userId: null, classroomId: null, sessionId: null }
  let storedFilePaths = []
  let failure

  try {
    const institution = await prisma.institution.create({
      data: { name: 'Temporary Image API Institution', code: `TIMG-${suffix}` },
    })
    created.institutionId = institution.id
    const user = await prisma.user.create({
      data: {
        fullName: 'Temporary Image API Manager',
        email: `image-manager-${suffix}@example.test`,
        passwordHash: 'integration-test-only-not-a-credential',
        role: 'INSTITUTION_MANAGER',
        institutionId: institution.id,
      },
    })
    created.userId = user.id
    const classroom = await prisma.classroom.create({ data: { name: 'Temporary Image API Room', institutionId: institution.id } })
    created.classroomId = classroom.id
    const session = await prisma.trainingSession.create({
      data: {
        title: 'Temporary Image API Session',
        courseName: 'Integration test',
        startTime: new Date('2026-11-29T09:00:00.000Z'),
        endTime: new Date('2026-11-29T10:00:00.000Z'),
        classroomId: classroom.id,
      },
    })
    created.sessionId = session.id

    const token = jwt.sign({ userId: user.id }, getJwtSecret(), { algorithm: 'HS256', expiresIn: '5m' })
    const imageBytes = await sharp({ create: { width: 16, height: 12, channels: 3, background: '#347ab1' } })
      .jpeg({ quality: 85 })
      .toBuffer()
    const unauthenticated = await fetch(`${baseUrl}/api/sessions/${session.id}/images`, { method: 'POST' })
    assert.equal(unauthenticated.status, 401, 'image upload still requires authentication')

    const form = new FormData()
    form.append('image', new Blob([imageBytes], { type: 'image/jpeg' }), 'integration-photo.jpg')
    const uploaded = await fetch(`${baseUrl}/api/sessions/${session.id}/images`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    })
    const uploadPayload = await uploaded.json()
    assert.equal(uploaded.status, 201, 'authenticated manager upload is accepted')
    assert.equal(uploadPayload.success, true)
    assert.equal(uploadPayload.data.sessionId, session.id)
    assert.equal(uploadPayload.data.mimeType, 'image/jpeg')
    assert.equal('filePath' in uploadPayload.data, false, 'response does not expose private storage paths')

    const imageRecord = await prisma.image.findUnique({ where: { id: uploadPayload.data.id }, select: { id: true, filePath: true } })
    assert.ok(imageRecord)
    storedFilePaths.push(imageRecord.filePath)

    const listed = await fetch(`${baseUrl}/api/sessions/${session.id}/images`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    const listPayload = await listed.json()
    assert.equal(listed.status, 200)
    assert.ok(listPayload.data.some((image) => image.id === uploadPayload.data.id))

    const metadata = await fetch(`${baseUrl}/api/images/${uploadPayload.data.id}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    const metadataPayload = await metadata.json()
    assert.equal(metadata.status, 200)
    assert.equal(metadataPayload.data.id, uploadPayload.data.id)
    assert.equal('filePath' in metadataPayload.data, false)

    const file = await fetch(`${baseUrl}/api/images/${uploadPayload.data.id}/file`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    assert.equal(file.status, 200)
    assert.equal(file.headers.get('content-type'), 'image/jpeg')
    assert.deepEqual(Buffer.from(await file.arrayBuffer()), imageBytes)
  } catch (error) {
    failure = error
  } finally {
    try {
      if (created.sessionId) {
        const records = await prisma.image.findMany({ where: { sessionId: created.sessionId }, select: { id: true, filePath: true } })
        storedFilePaths = [...new Set([...storedFilePaths, ...records.map((record) => record.filePath)])]
        await prisma.analysis.deleteMany({ where: { image: { sessionId: created.sessionId } } })
        await prisma.image.deleteMany({ where: { sessionId: created.sessionId } })
      }
      for (const filePath of storedFilePaths) await removeStoredFile(filePath)
      if (created.sessionId) await prisma.trainingSession.deleteMany({ where: { id: created.sessionId } })
      if (created.classroomId) await prisma.classroom.deleteMany({ where: { id: created.classroomId } })
      if (created.userId) await prisma.user.deleteMany({ where: { id: created.userId } })
      if (created.institutionId) await prisma.institution.deleteMany({ where: { id: created.institutionId } })
      if (created.institutionId) assert.equal(await prisma.institution.count({ where: { id: created.institutionId } }), 0)
      if (created.userId) assert.equal(await prisma.user.count({ where: { id: created.userId } }), 0)
      if (created.classroomId) assert.equal(await prisma.classroom.count({ where: { id: created.classroomId } }), 0)
      if (created.sessionId) {
        assert.equal(await prisma.trainingSession.count({ where: { id: created.sessionId } }), 0)
        assert.equal(await prisma.image.count({ where: { sessionId: created.sessionId } }), 0)
      }
    } catch (cleanupError) {
      failure ??= cleanupError
    }

    if (server.listening) {
      server.close()
      await once(server, 'close')
    }
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = previousNodeEnv
    await prisma.$disconnect()
  }

  if (failure) throw failure
})
