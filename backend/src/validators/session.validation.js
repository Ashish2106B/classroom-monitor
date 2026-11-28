const { TrainingSessionStatus } = require('../generated/prisma-cjs/enums.cjs')

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const validStatuses = new Set(Object.values(TrainingSessionStatus))
const createFields = new Set([
  'title', 'courseName', 'jobRole', 'trainerName', 'startTime', 'endTime', 'status', 'classroomId',
])
const updateFields = createFields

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

function optionalString(body, field, maxLength, { nullable = true } = {}) {
  if (!Object.hasOwn(body, field)) return undefined
  const value = body[field]
  if (value === null && nullable) return null
  if (typeof value !== 'string') {
    throw validationError(`${field} must be a string${nullable ? ' or null' : ''}`)
  }
  const trimmed = value.trim()
  if (trimmed.length === 0) {
    if (nullable) return null
    throw validationError(`${field} must not be empty`)
  }
  if (trimmed.length > maxLength) {
    throw validationError(`${field} must be ${maxLength} characters or fewer`)
  }
  return trimmed
}

function validateSessionId(id) {
  if (typeof id !== 'string' || !uuidPattern.test(id)) {
    throw validationError('Session ID must be a valid UUID')
  }
  return id
}

function validateClassroomId(id) {
  if (typeof id !== 'string' || !uuidPattern.test(id)) {
    throw validationError('classroomId must be a valid UUID')
  }
  return id
}

function parseDate(value, field) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw validationError(`${field} must be a valid date`)
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(Z|[+-]\d{2}:\d{2})?$/i.exec(value)
  if (!match) throw validationError(`${field} must be a valid date`)

  const [, yearText, monthText, dayText, hourText, minuteText, secondText = '0', timezone] = match
  const year = Number(yearText)
  const month = Number(monthText)
  const day = Number(dayText)
  const hour = Number(hourText)
  const minute = Number(minuteText)
  const second = Number(secondText)
  const daysByMonth = [31, (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)) ? 29 : 28,
    31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
  if (
    month < 1 || month > 12 || day < 1 || day > daysByMonth[month - 1]
    || hour > 23 || minute > 59 || second > 59
  ) {
    throw validationError(`${field} must be a valid date`)
  }
  if (timezone && timezone.toUpperCase() !== 'Z') {
    const [, offsetHours, offsetMinutes] = /[+-](\d{2}):(\d{2})$/.exec(timezone)
    if (Number(offsetHours) > 23 || Number(offsetMinutes) > 59) {
      throw validationError(`${field} must be a valid date`)
    }
  }

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) {
    throw validationError(`${field} must be a valid date`)
  }
  return date
}

function validateDateRange(startTime, endTime) {
  if (endTime <= startTime) {
    throw validationError('endTime must be later than startTime')
  }
}

function validateStatus(status) {
  if (typeof status !== 'string' || !validStatuses.has(status)) {
    throw validationError(`status must be one of: ${[...validStatuses].join(', ')}`)
  }
  return status
}

function validateCreateSession(body) {
  requireObject(body)
  rejectUnknownFields(body, createFields)

  const title = requiredString(body, 'title', 200)
  const classroomId = validateClassroomId(body.classroomId)
  const startTime = parseDate(body.startTime, 'startTime')
  const endTime = parseDate(body.endTime, 'endTime')
  validateDateRange(startTime, endTime)

  const courseName = optionalString(body, 'courseName', 200, { nullable: false })
  const jobRole = optionalString(body, 'jobRole', 120)
  const trainerName = optionalString(body, 'trainerName', 120)
  const status = Object.hasOwn(body, 'status') ? validateStatus(body.status) : undefined

  return {
    title,
    // The Prisma schema requires courseName; title is the API fallback when omitted.
    courseName: courseName === undefined ? title : courseName,
    classroomId,
    startTime,
    endTime,
    ...(jobRole !== undefined ? { jobRole } : {}),
    ...(trainerName !== undefined ? { trainerName } : {}),
    ...(status !== undefined ? { status } : {}),
  }
}

function validateUpdateSession(body) {
  requireObject(body)
  rejectUnknownFields(body, updateFields)
  if (Object.keys(body).length === 0) {
    throw validationError('At least one session field is required')
  }

  const data = {}
  if (Object.hasOwn(body, 'title')) data.title = requiredString(body, 'title', 200)
  if (Object.hasOwn(body, 'classroomId')) data.classroomId = validateClassroomId(body.classroomId)
  if (Object.hasOwn(body, 'courseName')) {
    data.courseName = requiredString(body, 'courseName', 200)
  }
  const jobRole = optionalString(body, 'jobRole', 120)
  const trainerName = optionalString(body, 'trainerName', 120)
  if (jobRole !== undefined) data.jobRole = jobRole
  if (trainerName !== undefined) data.trainerName = trainerName
  if (Object.hasOwn(body, 'startTime')) data.startTime = parseDate(body.startTime, 'startTime')
  if (Object.hasOwn(body, 'endTime')) data.endTime = parseDate(body.endTime, 'endTime')
  if (Object.hasOwn(body, 'status')) data.status = validateStatus(body.status)
  return data
}

module.exports = {
  validateClassroomId,
  validateCreateSession,
  validateSessionId,
  validateUpdateSession,
  validateDateRange,
}
