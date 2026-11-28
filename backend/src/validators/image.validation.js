const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function validationError(message) {
  const error = new Error(message)
  error.status = 400
  error.publicMessage = message
  return error
}

function validateImageId(id) {
  if (typeof id !== 'string' || !uuidPattern.test(id)) {
    throw validationError('Image ID must be a valid UUID')
  }
  return id
}

module.exports = { validateImageId }
