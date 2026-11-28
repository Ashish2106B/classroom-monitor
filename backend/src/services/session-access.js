const { UserRole } = require('../generated/prisma-cjs/enums.cjs')

function accessError(message) {
  const error = new Error(message)
  error.status = 403
  error.publicMessage = message
  return error
}

function getSessionAccessScope(user, { allowMonitor = false } = {}) {
  if (user.role === UserRole.ADMIN) return {}

  const isInstitutionReader = user.role === UserRole.INSTITUTION_MANAGER
    || (allowMonitor && user.role === UserRole.MONITOR)
  if (!isInstitutionReader) throw accessError('Insufficient permissions')
  if (!user.institutionId) throw accessError('No institution is assigned to this user')

  return { classroom: { institutionId: user.institutionId } }
}

async function lockSessionRow(tx, id) {
  // Serialize institution-scoped mutations with concurrent classroom reassignment.
  await tx.$queryRaw`SELECT "id" FROM "TrainingSession" WHERE "id" = ${id}::uuid FOR UPDATE`
}

module.exports = { getSessionAccessScope, lockSessionRow }
