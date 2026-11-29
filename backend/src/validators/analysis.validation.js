const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const allowedRequestFields = new Set(['imageIds'])
const maximumImageIdsPerRequest = 100

function validationError(message) {
  const error = new Error(message)
  error.status = 400
  error.publicMessage = message
  return error
}

function validateAnalysisId(id) {
  if (typeof id !== 'string' || !uuidPattern.test(id)) {
    throw validationError('Analysis ID must be a valid UUID')
  }
  return id
}

function validateAnalysisRequest(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw validationError('A JSON object is required')
  }

  const unsupportedField = Object.keys(body).find((field) => !allowedRequestFields.has(field))
  if (unsupportedField) throw validationError(`Unsupported field: ${unsupportedField}`)
  if (!Object.hasOwn(body, 'imageIds')) return null

  const { imageIds } = body
  if (!Array.isArray(imageIds) || imageIds.length === 0 || imageIds.length > maximumImageIdsPerRequest) {
    throw validationError(`imageIds must contain between 1 and ${maximumImageIdsPerRequest} image IDs`)
  }
  if (imageIds.some((id) => typeof id !== 'string' || !uuidPattern.test(id))) {
    throw validationError('Every image ID must be a valid UUID')
  }
  if (new Set(imageIds).size !== imageIds.length) {
    throw validationError('imageIds must not contain duplicates')
  }
  return imageIds
}

module.exports = { maximumImageIdsPerRequest, validateAnalysisId, validateAnalysisRequest }
