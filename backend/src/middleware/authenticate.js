const jwt = require('jsonwebtoken')
const prisma = require('../db')
const { getJwtSecret } = require('../services/jwt')

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function authenticationError() {
  const error = new Error('Authentication required')
  error.status = 401
  error.publicMessage = 'Authentication required'
  return error
}

async function authenticate(req, res, next) {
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

  let payload
  try {
    payload = jwt.verify(match[1], secret, { algorithms: ['HS256'] })
  } catch (error) {
    return next(authenticationError())
  }

  if (
    !payload
    || typeof payload !== 'object'
    || typeof payload.userId !== 'string'
    || !uuidPattern.test(payload.userId)
    || typeof payload.exp !== 'number'
  ) {
    return next(authenticationError())
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: { id: true, role: true, institutionId: true },
    })

    if (!user) {
      return next(authenticationError())
    }

    req.user = {
      userId: user.id,
      role: user.role,
      institutionId: user.institutionId,
    }
    return next()
  } catch (error) {
    return next(error)
  }
}

module.exports = authenticate
