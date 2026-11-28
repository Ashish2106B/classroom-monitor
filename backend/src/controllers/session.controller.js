const prisma = require('../db')
const { UserRole } = require('../generated/prisma-cjs/enums.cjs')
const {
  validateCreateSession,
  validateSessionId,
  validateUpdateSession,
  validateDateRange,
} = require('../validators/session.validation')

const sessionSelect = {
  id: true,
  title: true,
  courseName: true,
  jobRole: true,
  trainerName: true,
  startTime: true,
  endTime: true,
  status: true,
  classroomId: true,
  createdAt: true,
  updatedAt: true,
}

function publicError(status, message) {
  const error = new Error(message)
  error.status = status
  error.publicMessage = message
  return error
}

function accessScope(req) {
  if (req.user.role !== UserRole.INSTITUTION_MANAGER) return {}
  if (!req.user.institutionId) {
    throw publicError(403, 'No institution is assigned to this user')
  }
  return { classroom: { institutionId: req.user.institutionId } }
}

async function findAllowedClassroom(classroomId, scope, client = prisma) {
  return client.classroom.findFirst({
    where: { id: classroomId, ...(scope.classroom ? { institutionId: scope.classroom.institutionId } : {}) },
    select: { id: true },
  })
}

async function lockSessionRow(tx, id) {
  // Keep concurrent classroom reassignment blocked until the authorization check and mutation commit.
  await tx.$queryRaw`SELECT "id" FROM "TrainingSession" WHERE "id" = ${id}::uuid FOR UPDATE`
}

async function createSession(req, res, next) {
  try {
    const scope = accessScope(req)
    const data = validateCreateSession(req.body)
    const classroom = await findAllowedClassroom(data.classroomId, scope)
    if (!classroom) throw publicError(404, 'Classroom not found')

    const session = await prisma.trainingSession.create({ data, select: sessionSelect })
    return res.status(201).json({
      success: true,
      message: 'Training session created successfully',
      data: session,
    })
  } catch (error) {
    if (error.code === 'P2003') return next(publicError(404, 'Classroom not found'))
    return next(error)
  }
}

async function listSessions(req, res, next) {
  try {
    const scope = accessScope(req)
    const sessions = await prisma.trainingSession.findMany({
      where: scope,
      select: sessionSelect,
      orderBy: [{ startTime: 'asc' }, { id: 'asc' }],
    })
    return res.status(200).json({
      success: true,
      message: 'Training sessions retrieved successfully',
      data: sessions,
    })
  } catch (error) {
    return next(error)
  }
}

async function getSession(req, res, next) {
  try {
    const scope = accessScope(req)
    const id = validateSessionId(req.params.id)
    const session = await prisma.trainingSession.findFirst({
      where: { id, ...scope },
      select: sessionSelect,
    })
    if (!session) throw publicError(404, 'Training session not found')
    return res.status(200).json({
      success: true,
      message: 'Training session retrieved successfully',
      data: session,
    })
  } catch (error) {
    return next(error)
  }
}

async function updateSession(req, res, next) {
  try {
    const scope = accessScope(req)
    const id = validateSessionId(req.params.id)
    const data = validateUpdateSession(req.body)
    const session = await prisma.$transaction(async (tx) => {
      if (req.user.role === UserRole.INSTITUTION_MANAGER) await lockSessionRow(tx, id)

      const existing = await tx.trainingSession.findFirst({
        where: { id, ...scope },
        select: { id: true, startTime: true, endTime: true },
      })
      if (!existing) throw publicError(404, 'Training session not found')

      const startTime = data.startTime ?? existing.startTime
      const endTime = data.endTime ?? existing.endTime
      validateDateRange(startTime, endTime)

      if (data.classroomId) {
        const classroom = await findAllowedClassroom(data.classroomId, scope, tx)
        if (!classroom) throw publicError(404, 'Classroom not found')
      }

      return tx.trainingSession.update({ where: { id }, data, select: sessionSelect })
    })
    return res.status(200).json({
      success: true,
      message: 'Training session updated successfully',
      data: session,
    })
  } catch (error) {
    if (error.code === 'P2025') return next(publicError(404, 'Training session not found'))
    if (error.code === 'P2003') return next(publicError(404, 'Classroom not found'))
    return next(error)
  }
}

async function deleteSession(req, res, next) {
  try {
    const scope = accessScope(req)
    const id = validateSessionId(req.params.id)
    await prisma.$transaction(async (tx) => {
      if (req.user.role === UserRole.INSTITUTION_MANAGER) await lockSessionRow(tx, id)

      const existing = await tx.trainingSession.findFirst({
        where: { id, ...scope },
        select: { id: true },
      })
      if (!existing) throw publicError(404, 'Training session not found')

      const imageCount = await tx.image.count({ where: { sessionId: id } })
      if (imageCount > 0) {
        throw publicError(409, 'Training session cannot be deleted while images depend on it')
      }

      await tx.trainingSession.delete({ where: { id } })
    })
    return res.status(200).json({
      success: true,
      message: 'Training session deleted successfully',
      data: { id },
    })
  } catch (error) {
    if (error.code === 'P2003' || error.code === 'P2014') {
      return next(publicError(409, 'Training session cannot be deleted while images depend on it'))
    }
    if (error.code === 'P2025') return next(publicError(404, 'Training session not found'))
    return next(error)
  }
}

module.exports = { createSession, deleteSession, getSession, listSessions, updateSession }
