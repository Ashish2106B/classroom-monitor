const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const createFields = new Set(['name', 'institutionId', 'roomNumber', 'capacity', 'description'])
const managerCreateFields = new Set(['name', 'roomNumber', 'capacity', 'description'])
const updateFields = new Set(['name', 'roomNumber', 'capacity', 'description'])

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
  const unknownField = Object.keys(body).find((field) => !allowedFields.has(field))
  if (unknownField) throw validationError(`Unsupported field: ${unknownField}`)
}

function requiredString(body, field, maxLength) {
  const value = body[field]
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw validationError(`${field} is required`)
  }
  const trimmed = value.trim()
  if (trimmed.length > maxLength) {
    throw validationError(`${field} must be ${maxLength} characters or fewer`)
  }
  return trimmed
}

function optionalText(body, field, maxLength) {
  if (!Object.hasOwn(body, field)) return undefined
  const value = body[field]
  if (value === null) return null
  if (typeof value !== 'string') {
    throw validationError(`${field} must be a string or null`)
  }
  const trimmed = value.trim()
  if (trimmed.length > maxLength) {
    throw validationError(`${field} must be ${maxLength} characters or fewer`)
  }
  return trimmed.length === 0 ? null : trimmed
}

function optionalCapacity(body) {
  if (!Object.hasOwn(body, 'capacity')) return undefined
  const value = body.capacity
  if (value === null) return null
  if (!Number.isSafeInteger(value) || value < 1 || value > 2147483647) {
    throw validationError('capacity must be a positive integer')
  }
  return value
}

function validateClassroomId(id) {
  if (typeof id !== 'string' || !uuidPattern.test(id)) {
    throw validationError('Classroom ID must be a valid UUID')
  }
  return id
}

function validateCreateClassroom(body, role) {
  requireObject(body)
  const allowedFields = role === 'INSTITUTION_MANAGER' ? managerCreateFields : createFields
  rejectUnknownFields(body, allowedFields)

  const data = { name: requiredString(body, 'name', 120) }
  if (role !== 'INSTITUTION_MANAGER') {
    if (typeof body.institutionId !== 'string' || !uuidPattern.test(body.institutionId)) {
      throw validationError('institutionId must be a valid UUID')
    }
    data.institutionId = body.institutionId
  }

  const roomNumber = optionalText(body, 'roomNumber', 50)
  const capacity = optionalCapacity(body)
  const description = optionalText(body, 'description', 1000)
  if (roomNumber !== undefined) data.roomNumber = roomNumber
  if (capacity !== undefined) data.capacity = capacity
  if (description !== undefined) data.description = description
  return data
}

function validateUpdateClassroom(body) {
  requireObject(body)
  rejectUnknownFields(body, updateFields)
  if (Object.keys(body).length === 0) {
    throw validationError('At least one classroom field is required')
  }

  const data = {}
  if (Object.hasOwn(body, 'name')) data.name = requiredString(body, 'name', 120)
  const roomNumber = optionalText(body, 'roomNumber', 50)
  const capacity = optionalCapacity(body)
  const description = optionalText(body, 'description', 1000)
  if (roomNumber !== undefined) data.roomNumber = roomNumber
  if (capacity !== undefined) data.capacity = capacity
  if (description !== undefined) data.description = description
  return data
}

module.exports = { validateClassroomId, validateCreateClassroom, validateUpdateClassroom }
