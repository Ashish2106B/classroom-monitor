function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error)
  }

  const requestedStatus = Number(error.statusCode || error.status)
  const statusCode = Number.isInteger(requestedStatus) && requestedStatus >= 400 && requestedStatus < 600
    ? requestedStatus
    : 500
  const isDevelopment = process.env.NODE_ENV === 'development'

  let message = 'Request could not be processed'
  if (statusCode === 404) {
    message = 'Route not found'
  } else if (statusCode >= 500) {
    message = 'Internal server error'
  } else if (error.publicMessage) {
    message = error.publicMessage
  }

  const response = {
    success: false,
    message: isDevelopment && error.message ? error.message : message,
  }

  if (isDevelopment) {
    response.error = {
      name: error.name,
      details: error.message,
      stack: error.stack,
    }
  }

  return res.status(statusCode).json(response)
}

module.exports = errorHandler
