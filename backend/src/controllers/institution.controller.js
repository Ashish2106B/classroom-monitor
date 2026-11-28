const prisma = require('../db')
const {
  validateCreateInstitution,
  validateInstitutionId,
  validateManagerUpdateInstitution,
  validateStatusBody,
  validateUpdateInstitution,
} = require('../validators/institution.validation')
const { UserRole } = require('../generated/prisma-cjs/enums.cjs')

const institutionSelect = {
  id: true,
  name: true,
  code: true,
  address: true,
  district: true,
  state: true,
  contactEmail: true,
  contactPhone: true,
  status: true,
  createdAt: true,
  updatedAt: true,
}

function publicError(status, message) {
  const error = new Error(message)
  error.status = status
  error.publicMessage = message
  return error
}

async function ensureCodeAvailable(code, excludeId) {
  const existing = await prisma.institution.findFirst({
    where: {
      code: { equals: code, mode: 'insensitive' },
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
    select: { id: true },
  })

  if (existing) {
    throw publicError(409, 'Institution code already exists')
  }
}

async function createInstitution(req, res, next) {
  try {
    const data = validateCreateInstitution(req.body)
    await ensureCodeAvailable(data.code)
    const institution = await prisma.institution.create({ data, select: institutionSelect })

    return res.status(201).json({
      success: true,
      message: 'Institution created successfully',
      data: institution,
    })
  } catch (error) {
    if (error.code === 'P2002') {
      return next(publicError(409, 'Institution code already exists'))
    }
    return next(error)
  }
}

async function listInstitutions(req, res, next) {
  try {
    const institutions = await prisma.institution.findMany({
      select: institutionSelect,
      orderBy: { name: 'asc' },
    })

    return res.status(200).json({
      success: true,
      message: 'Institutions retrieved successfully',
      data: institutions,
    })
  } catch (error) {
    return next(error)
  }
}

async function getInstitution(req, res, next) {
  try {
    const id = validateInstitutionId(req.params.id)
    const institution = await prisma.institution.findUnique({
      where: { id },
      select: institutionSelect,
    })

    if (!institution) {
      throw publicError(404, 'Institution not found')
    }

    return res.status(200).json({
      success: true,
      message: 'Institution retrieved successfully',
      data: institution,
    })
  } catch (error) {
    return next(error)
  }
}

async function updateInstitution(req, res, next) {
  try {
    const id = validateInstitutionId(req.params.id)
    const data = validateUpdateInstitution(req.body)
    const existing = await prisma.institution.findUnique({ where: { id }, select: { id: true } })

    if (!existing) {
      throw publicError(404, 'Institution not found')
    }

    if (data.code !== undefined) {
      await ensureCodeAvailable(data.code, id)
    }

    const institution = await prisma.institution.update({ where: { id }, data, select: institutionSelect })
    return res.status(200).json({
      success: true,
      message: 'Institution updated successfully',
      data: institution,
    })
  } catch (error) {
    if (error.code === 'P2002') {
      return next(publicError(409, 'Institution code already exists'))
    }
    return next(error)
  }
}

async function updateInstitutionStatus(req, res, next) {
  try {
    const id = validateInstitutionId(req.params.id)
    const status = validateStatusBody(req.body)
    const existing = await prisma.institution.findUnique({ where: { id }, select: { id: true } })

    if (!existing) {
      throw publicError(404, 'Institution not found')
    }

    const institution = await prisma.institution.update({
      where: { id },
      data: { status },
      select: institutionSelect,
    })

    return res.status(200).json({
      success: true,
      message: 'Institution status updated successfully',
      data: institution,
    })
  } catch (error) {
    return next(error)
  }
}

async function getMyInstitution(req, res, next) {
  try {
    if (req.user.role === UserRole.ADMIN) {
      throw publicError(403, 'Administrators do not have a personal institution')
    }

    const institutionId = req.user.institutionId
    if (!institutionId) {
      throw publicError(403, 'No institution is assigned to this user')
    }

    const institution = await prisma.institution.findUnique({
      where: { id: institutionId },
      select: institutionSelect,
    })

    if (!institution) {
      throw publicError(404, 'Assigned institution not found')
    }

    return res.status(200).json({
      success: true,
      message: 'Assigned institution retrieved successfully',
      data: institution,
    })
  } catch (error) {
    return next(error)
  }
}

async function updateMyInstitution(req, res, next) {
  try {
    if (req.user.role !== UserRole.INSTITUTION_MANAGER) {
      throw publicError(403, 'Only institution managers can update their assigned institution')
    }

    const institutionId = req.user.institutionId
    if (!institutionId) {
      throw publicError(403, 'No institution is assigned to this user')
    }

    const data = validateManagerUpdateInstitution(req.body)
    const existing = await prisma.institution.findUnique({
      where: { id: institutionId },
      select: { id: true },
    })

    if (!existing) {
      throw publicError(404, 'Assigned institution not found')
    }

    const institution = await prisma.institution.update({
      where: { id: institutionId },
      data,
      select: institutionSelect,
    })

    return res.status(200).json({
      success: true,
      message: 'Assigned institution updated successfully',
      data: institution,
    })
  } catch (error) {
    return next(error)
  }
}

module.exports = {
  createInstitution,
  getInstitution,
  getMyInstitution,
  listInstitutions,
  updateInstitution,
  updateInstitutionStatus,
  updateMyInstitution,
}
