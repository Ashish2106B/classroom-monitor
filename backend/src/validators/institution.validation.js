const { InstitutionStatus } = require('../generated/prisma-cjs/enums.cjs')

const validStatuses = new Set(Object.values(InstitutionStatus))
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const phoneCharacters = /^\+?[0-9\s().-]+$/
const createFields = new Set([
  'name', 'code', 'address', 'district', 'state', 'contactEmail', 'contactPhone', 'status',
])
const updateFields = new Set([
  'name', 'code', 'address', 'district', 'state', 'contactEmail', 'contactPhone',
])
const managerUpdateFields = new Set([
  'name', 'address', 'district', 'state', 'contactEmail', 'contactPhone',
])

function validationError(message) {
  const error = new Error(message)
  error.status = 400
  error.publicMessage = message
  return error
}

function requireObject(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('A JSON object is required')
  }
}

function rejectUnknownFields(body, allowedFields) {
  const unknownFields = Object.keys(body).filter((field) => !allowedFields.has(field))
  if (unknownFields.length > 0) {
    throw validationError(`Unsupported field: ${unknownFields[0]}`)
  }
}

function requiredString(body, field) {
  const value = body[field]
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw validationError(`${field} is required`)
  }
  return value.trim()
}

function optionalText(body, field) {
  if (!Object.hasOwn(body, field)) return undefined
  const value = body[field]
  if (value === null) return null
  if (typeof value !== 'string') {
    throw validationError(`${field} must be a string or null`)
  }
  const trimmed = value.trim()
  return trimmed.length === 0 ? null : trimmed
}

function optionalEmail(body, field) {
  const value = optionalText(body, field)
  if (value === undefined || value === null) return value
  if (!emailPattern.test(value)) {
    throw validationError(`${field} must be a valid email address`)
  }
  return value.toLowerCase()
}

function optionalPhone(body, field) {
  const value = optionalText(body, field)
  if (value === undefined || value === null) return value
  const digits = value.replace(/\D/g, '')
  if (!phoneCharacters.test(value) || digits.length < 7 || digits.length > 15) {
    throw validationError(`${field} must be a valid phone number`)
  }
  return value
}

function validateStatus(status) {
  if (typeof status !== 'string' || !validStatuses.has(status)) {
    throw validationError('Status must be PENDING, ACTIVE, UNDER_REVIEW, or INACTIVE')
  }
  return status
}

function validateCreateInstitution(body) {
  requireObject(body)
  rejectUnknownFields(body, createFields)

  const data = {
    name: requiredString(body, 'name'),
    code: requiredString(body, 'code').toUpperCase(),
  }

  for (const field of ['address', 'district', 'state']) {
    const value = optionalText(body, field)
    if (value !== undefined) data[field] = value
  }

  const contactEmail = optionalEmail(body, 'contactEmail')
  if (contactEmail !== undefined) data.contactEmail = contactEmail

  const contactPhone = optionalPhone(body, 'contactPhone')
  if (contactPhone !== undefined) data.contactPhone = contactPhone

  if (Object.hasOwn(body, 'status')) {
    data.status = validateStatus(body.status)
  }

  return data
}

function validateUpdateInstitution(body) {
  requireObject(body)
  rejectUnknownFields(body, updateFields)

  if (Object.keys(body).length === 0) {
    throw validationError('At least one institution field is required')
  }

  const data = {}
  if (Object.hasOwn(body, 'name')) data.name = requiredString(body, 'name')
  if (Object.hasOwn(body, 'code')) data.code = requiredString(body, 'code').toUpperCase()

  for (const field of ['address', 'district', 'state']) {
    const value = optionalText(body, field)
    if (value !== undefined) data[field] = value
  }

  const contactEmail = optionalEmail(body, 'contactEmail')
  if (contactEmail !== undefined) data.contactEmail = contactEmail

  const contactPhone = optionalPhone(body, 'contactPhone')
  if (contactPhone !== undefined) data.contactPhone = contactPhone

  return data
}

function validateManagerUpdateInstitution(body) {
  requireObject(body)
  rejectUnknownFields(body, managerUpdateFields)

  if (Object.keys(body).length === 0) {
    throw validationError('At least one institution field is required')
  }

  const data = {}
  if (Object.hasOwn(body, 'name')) data.name = requiredString(body, 'name')

  for (const field of ['address', 'district', 'state']) {
    const value = optionalText(body, field)
    if (value !== undefined) data[field] = value
  }

  const contactEmail = optionalEmail(body, 'contactEmail')
  if (contactEmail !== undefined) data.contactEmail = contactEmail

  const contactPhone = optionalPhone(body, 'contactPhone')
  if (contactPhone !== undefined) data.contactPhone = contactPhone

  return data
}

function validateInstitutionId(id) {
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
  if (typeof id !== 'string' || !uuidPattern.test(id)) {
    throw validationError('Institution ID must be a valid UUID')
  }
  return id
}

function validateStatusBody(body) {
  requireObject(body)
  rejectUnknownFields(body, new Set(['status']))
  return validateStatus(body.status)
}

module.exports = {
  validateCreateInstitution,
  validateInstitutionId,
  validateManagerUpdateInstitution,
  validateStatusBody,
  validateUpdateInstitution,
}
