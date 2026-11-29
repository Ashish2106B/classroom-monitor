function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error)
  }

  const requestedStatus = Number(error.statusCode || error.status)
  const statusCode = Number.isInteger(requestedStatus) && requestedStatus >= 400 && requestedStatus < 600
    ? requestedStatus
    : 500
  const isDevelopment = process.env.NODE_ENV === 'development'
  const isImageApiRequest = req.path.startsWith('/api/images/')
    || /^\/api\/sessions\/[^/]+\/images(?:\/|$)/.test(req.path)
  const isAnalysisApiRequest = req.path.startsWith('/api/analyses/')
    || /^\/api\/sessions\/[^/]+\/analyses(?:\/|$)/.test(req.path)
  const exposeDevelopmentDetails = isDevelopment && !isImageApiRequest && !isAnalysisApiRequest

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
    message: exposeDevelopmentDetails && error.message ? error.message : message,
  }

  if (exposeDevelopmentDetails) {
    response.error = {
      name: error.name,
      details: error.message,
      stack: error.stack,
    }
  }

  return res.status(statusCode).json(response)
}

module.exports = errorHandler
