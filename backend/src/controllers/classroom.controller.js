const prisma = require('../db')
const { UserRole } = require('../generated/prisma-cjs/enums.cjs')
const {
  validateClassroomId,
  validateCreateClassroom,
  validateUpdateClassroom,
} = require('../validators/classroom.validation')

const classroomSelect = {
  id: true,
  name: true,
  roomNumber: true,
  capacity: true,
  description: true,
  institutionId: true,
  createdAt: true,
  updatedAt: true,
}

function publicError(status, message) {
  const error = new Error(message)
  error.status = status
  error.publicMessage = message
  return error
}

function requireManagerInstitution(req) {
  const institutionId = req.user.institutionId
  if (!institutionId) {
    throw publicError(403, 'No institution is assigned to this user')
  }
  return institutionId
}

function classroomScope(req) {
  return req.user.role === UserRole.INSTITUTION_MANAGER
    ? { institutionId: requireManagerInstitution(req) }
    : {}
}

async function createClassroom(req, res, next) {
  try {
    const data = validateCreateClassroom(req.body, req.user.role)
    if (req.user.role === UserRole.INSTITUTION_MANAGER) {
      data.institutionId = requireManagerInstitution(req)
    }

    const institution = await prisma.institution.findUnique({
      where: { id: data.institutionId },
      select: { id: true },
    })
    if (!institution) throw publicError(404, 'Institution not found')

    const classroom = await prisma.classroom.create({ data, select: classroomSelect })
    return res.status(201).json({
      success: true,
      message: 'Classroom created successfully',
      data: classroom,
    })
  } catch (error) {
    if (error.code === 'P2003') return next(publicError(404, 'Institution not found'))
    return next(error)
  }
}

async function listClassrooms(req, res, next) {
  try {
    const classrooms = await prisma.classroom.findMany({
      where: classroomScope(req),
      select: classroomSelect,
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    })
    return res.status(200).json({
      success: true,
      message: 'Classrooms retrieved successfully',
      data: classrooms,
    })
  } catch (error) {
    return next(error)
  }
}

async function getClassroom(req, res, next) {
  try {
    const id = validateClassroomId(req.params.id)
    const classroom = await prisma.classroom.findFirst({
      where: { id, ...classroomScope(req) },
      select: classroomSelect,
    })
    if (!classroom) throw publicError(404, 'Classroom not found')
    return res.status(200).json({
      success: true,
      message: 'Classroom retrieved successfully',
      data: classroom,
    })
  } catch (error) {
    return next(error)
  }
}

async function updateClassroom(req, res, next) {
  try {
    const id = validateClassroomId(req.params.id)
    const data = validateUpdateClassroom(req.body)
    const where = { id, ...classroomScope(req) }
    const existing = await prisma.classroom.findFirst({ where, select: { id: true } })
    if (!existing) throw publicError(404, 'Classroom not found')

    const classroom = await prisma.classroom.update({ where: { id }, data, select: classroomSelect })
    return res.status(200).json({
      success: true,
      message: 'Classroom updated successfully',
      data: classroom,
    })
  } catch (error) {
    if (error.code === 'P2025') return next(publicError(404, 'Classroom not found'))
    return next(error)
  }
}

async function deleteClassroom(req, res, next) {
  try {
    const id = validateClassroomId(req.params.id)
    const where = { id, ...classroomScope(req) }
    const existing = await prisma.classroom.findFirst({ where, select: { id: true } })
    if (!existing) throw publicError(404, 'Classroom not found')

    const dependentSessions = await prisma.trainingSession.count({ where: { classroomId: id } })
    if (dependentSessions > 0) {
      throw publicError(409, 'Classroom cannot be deleted while training sessions depend on it')
    }

    await prisma.classroom.delete({ where: { id } })
    return res.status(200).json({
      success: true,
      message: 'Classroom deleted successfully',
      data: { id },
    })
  } catch (error) {
    if (error.code === 'P2003' || error.code === 'P2014') {
      return next(publicError(409, 'Classroom cannot be deleted while training sessions depend on it'))
    }
    if (error.code === 'P2025') return next(publicError(404, 'Classroom not found'))
    return next(error)
  }
}

module.exports = { createClassroom, deleteClassroom, getClassroom, listClassrooms, updateClassroom }
