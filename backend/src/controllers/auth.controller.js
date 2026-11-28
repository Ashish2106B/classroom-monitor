const bcrypt = require('bcryptjs')
const prisma = require('../db')
const { UserRole } = require('../generated/prisma-cjs/enums.cjs')
const { createAccessToken } = require('../services/jwt')

const validRoles = new Set(Object.values(UserRole))
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const bcryptRounds = 12
const bcryptMaximumBytes = 72
const dummyPasswordHash = bcrypt.hashSync('classroom-monitor-invalid-user', bcryptRounds)

function requestError(status, message) {
  const error = new Error(message)
  error.status = status
  error.publicMessage = message
  return error
}

async function registerUser(req, res, next) {
  try {
    const body = req.body
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw requestError(400, 'A JSON object is required')
    }

    const { fullName, email, password, role } = body

    if (typeof fullName !== 'string' || fullName.trim().length === 0) {
      throw requestError(400, 'Full name is required')
    }

    if (typeof email !== 'string' || !emailPattern.test(email.trim())) {
      throw requestError(400, 'A valid email address is required')
    }

    if (typeof password !== 'string' || Array.from(password).length < 8) {
      throw requestError(400, 'Password must be at least 8 characters long')
    }

    if (Buffer.byteLength(password, 'utf8') > bcryptMaximumBytes) {
      throw requestError(400, 'Password must not exceed 72 UTF-8 bytes')
    }

    if (typeof role !== 'string' || !validRoles.has(role)) {
      throw requestError(400, 'Role must be ADMIN, INSTITUTION_MANAGER, or MONITOR')
    }

    const institutionId = body.institutionId ?? null
    if (institutionId !== null && (typeof institutionId !== 'string' || !uuidPattern.test(institutionId))) {
      throw requestError(400, 'Institution ID must be a valid UUID')
    }

    if (role !== UserRole.ADMIN && institutionId === null) {
      throw requestError(400, 'An institution is required for this role')
    }

    if (institutionId !== null) {
      const institution = await prisma.institution.findUnique({
        where: { id: institutionId },
        select: { id: true },
      })

      if (!institution) {
        throw requestError(404, 'Institution not found')
      }
    }

    const normalizedEmail = email.trim().toLowerCase()
    const existingUser = await prisma.user.findFirst({
      where: { email: { equals: normalizedEmail, mode: 'insensitive' } },
      select: { id: true },
    })

    if (existingUser) {
      throw requestError(409, 'Email is already registered')
    }

    const passwordHash = await bcrypt.hash(password, bcryptRounds)
    const user = await prisma.user.create({
      data: {
        fullName: fullName.trim(),
        email: normalizedEmail,
        passwordHash,
        role,
        institutionId,
      },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        institutionId: true,
        createdAt: true,
        updatedAt: true,
      },
    })

    return res.status(201).json({
      success: true,
      message: 'User registered successfully',
      data: user,
    })
  } catch (error) {
    if (error.code === 'P2002') {
      return next(requestError(409, 'Email is already registered'))
    }

    return next(error)
  }
}

async function loginUser(req, res, next) {
  try {
    const body = req.body
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      throw requestError(400, 'A JSON object is required')
    }

    const { email, password } = body

    if (typeof email !== 'string' || !emailPattern.test(email.trim())) {
      throw requestError(400, 'A valid email address is required')
    }

    if (typeof password !== 'string' || password.length === 0) {
      throw requestError(400, 'Password is required')
    }

    if (Buffer.byteLength(password, 'utf8') > bcryptMaximumBytes) {
      throw requestError(400, 'Password must not exceed 72 UTF-8 bytes')
    }

    const normalizedEmail = email.trim().toLowerCase()
    const user = await prisma.user.findFirst({
      where: { email: { equals: normalizedEmail, mode: 'insensitive' } },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        institutionId: true,
        passwordHash: true,
      },
    })

    const passwordHash = user ? user.passwordHash : dummyPasswordHash
    const passwordMatches = await bcrypt.compare(password, passwordHash)

    if (!user || !passwordMatches) {
      throw requestError(401, 'Invalid email or password')
    }

    const token = createAccessToken(user)

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      token,
      data: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        role: user.role,
        institutionId: user.institutionId,
      },
    })
  } catch (error) {
    return next(error)
  }
}

async function getCurrentUser(req, res, next) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.user.userId },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        institutionId: true,
      },
    })

    if (!user) {
      throw requestError(401, 'Authentication required')
    }

    return res.status(200).json({
      success: true,
      message: 'Authenticated user retrieved',
      data: user,
    })
  } catch (error) {
    return next(error)
  }
}

module.exports = { registerUser, loginUser, getCurrentUser }
