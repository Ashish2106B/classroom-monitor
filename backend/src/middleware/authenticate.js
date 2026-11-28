const jwt = require('jsonwebtoken')
const { UserRole } = require('../generated/prisma-cjs/enums.cjs')
const { getJwtSecret } = require('../services/jwt')

const validRoles = new Set(Object.values(UserRole))
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function authenticationError() {
  const error = new Error('Authentication required')
  error.status = 401
  error.publicMessage = 'Authentication required'
  return error
}

function authenticate(req, res, next) {
  const authorization = req.get('authorization')
  const match = typeof authorization === 'string'
    ? /^Bearer\s+(\S+)$/i.exec(authorization.trim())
    : null

  if (!match) {
    return next(authenticationError())
  }

  let secret
  try {
    secret = getJwtSecret()
  } catch (error) {
    return next(error)
  }

  try {
    const payload = jwt.verify(match[1], secret, { algorithms: ['HS256'] })
    if (
      !payload
      || typeof payload !== 'object'
      || typeof payload.userId !== 'string'
      || !uuidPattern.test(payload.userId)
      || !validRoles.has(payload.role)
      || !(payload.institutionId === null || (typeof payload.institutionId === 'string' && uuidPattern.test(payload.institutionId)))
      || typeof payload.exp !== 'number'
    ) {
      return next(authenticationError())
    }

    req.user = {
      userId: payload.userId,
      role: payload.role,
      institutionId: payload.institutionId,
    }
    return next()
  } catch (error) {
    return next(authenticationError())
  }
}

module.exports = authenticate
