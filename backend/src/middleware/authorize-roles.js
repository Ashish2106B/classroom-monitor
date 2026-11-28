const { UserRole } = require('../generated/prisma-cjs/enums.cjs')

const validRoles = new Set(Object.values(UserRole))

function accessError(status, message) {
  const error = new Error(message)
  error.status = status
  error.publicMessage = message
  return error
}

function authorizeRoles(...roles) {
  const allowedRoles = roles.flat()

  if (allowedRoles.length === 0 || allowedRoles.some((role) => !validRoles.has(role))) {
    throw new TypeError('authorizeRoles requires one or more valid UserRole values')
  }

  return function authorizeRole(req, res, next) {
    if (!req.user) {
      return next(accessError(401, 'Authentication required'))
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(accessError(403, 'Insufficient permissions'))
    }

    return next()
  }
}

module.exports = authorizeRoles
