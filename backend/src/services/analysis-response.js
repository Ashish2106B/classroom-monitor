const { AnalysisStatus } = require('../generated/prisma-cjs/enums.cjs')
const sensitiveResultKeyPattern = /(?:path|stored.?name|file.?name|stack|secret|token|password|internal.?error)/i
const internalDetailPattern = /(?:file:\/\/|[a-z]:[\\/]|\/(?:Users|private|tmp|var|home|root|etc|opt|srv|usr|mnt|workspace)\b|(?:Error|TypeError|RangeError):[\s\S]*\n\s+at\s)/i

const analysisSelect = {
  id: true,
  status: true,
  peopleCount: true,
  imageQualityScore: true,
  results: true,
  summary: true,
  errorMessage: true,
  createdAt: true,
  completedAt: true,
  imageId: true,
  image: {
    select: {
      id: true,
      originalName: true,
      mimeType: true,
      fileSizeBytes: true,
      uploadedAt: true,
      sessionId: true,
    },
  },
}

function publicAnalysis(analysis) {
  const failedMessage = analysis.status === AnalysisStatus.FAILED
    ? [
      'No computer-vision processor is configured. No analysis results were generated.',
      'Analysis processing failed. Please retry or request human review.',
    ].includes(analysis.errorMessage)
      ? analysis.errorMessage
      : 'Analysis processing failed. Please retry or request human review.'
    : null

  const completed = analysis.status === AnalysisStatus.COMPLETED
  const safeSummary = completed && typeof analysis.summary === 'string' && !internalDetailPattern.test(analysis.summary)
    ? analysis.summary
    : null
  return {
    id: analysis.id,
    status: analysis.status,
    peopleCount: completed ? analysis.peopleCount : null,
    imageQualityScore: completed ? analysis.imageQualityScore : null,
    results: completed ? sanitizeResults(analysis.results) : null,
    summary: safeSummary,
    errorMessage: failedMessage,
    createdAt: analysis.createdAt,
    completedAt: analysis.completedAt,
    imageId: analysis.imageId,
    image: analysis.image,
  }
}

function sanitizeResults(value) {
  if (value == null || typeof value === 'boolean' || typeof value === 'number') return value
  if (typeof value === 'string') return internalDetailPattern.test(value) ? null : value
  if (Array.isArray(value)) return value.map(sanitizeResults)
  if (typeof value !== 'object') return null

  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !sensitiveResultKeyPattern.test(key))
    .map(([key, entry]) => [key, sanitizeResults(entry)]))
}

module.exports = { analysisSelect, publicAnalysis, sanitizeResults }
