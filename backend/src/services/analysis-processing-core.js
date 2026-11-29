const PROCESSOR_UNAVAILABLE_MESSAGE = 'No computer-vision processor is configured. No analysis results were generated.'
const PROCESSING_FAILURE_MESSAGE = 'Analysis processing failed. Please retry or request human review.'

function processorUnavailableError() {
  const error = new Error(PROCESSOR_UNAVAILABLE_MESSAGE)
  error.code = 'ANALYSIS_PROCESSOR_UNAVAILABLE'
  return error
}

function validateProcessorResult(result) {
  if (!result || typeof result !== 'object' || Array.isArray(result)) {
    throw new Error('Invalid processor response')
  }
  const allowedFields = new Set(['peopleCount', 'imageQualityScore', 'results', 'summary'])
  if (Object.keys(result).some((field) => !allowedFields.has(field))) {
    throw new Error('Invalid processor response')
  }
  if (result.peopleCount != null && (!Number.isSafeInteger(result.peopleCount) || result.peopleCount < 0)) {
    throw new Error('Invalid processor response')
  }
  if (result.imageQualityScore != null && !Number.isFinite(result.imageQualityScore)) {
    throw new Error('Invalid processor response')
  }
  if (result.summary != null && (typeof result.summary !== 'string' || result.summary.length > 4000)) {
    throw new Error('Invalid processor response')
  }
  if (result.results !== undefined && result.results !== null) {
    const serialized = JSON.stringify(result.results)
    if (serialized === undefined) throw new Error('Invalid processor response')
    return { ...result, results: JSON.parse(serialized) }
  }
  return result
}

function createAnalysisProcessingService({
  db,
  processor = null,
  schedule = (callback) => setImmediate(callback),
  now = () => new Date(),
}) {
  async function process(analysisId) {
    const claimed = await db.analysis.updateMany({
      where: { id: analysisId, status: 'PENDING' },
      data: { status: 'PROCESSING', errorMessage: null },
    })
    if (claimed.count !== 1) return false

    try {
      const analysis = await db.analysis.findUnique({
        where: { id: analysisId },
        include: {
          image: { select: { id: true, filePath: true, mimeType: true, fileSizeBytes: true } },
        },
      })
      if (!analysis) throw new Error('Analysis record is unavailable')
      if (typeof processor !== 'function') throw processorUnavailableError()

      const result = validateProcessorResult(await processor({ analysisId, image: analysis.image }))
      const data = {
        status: 'COMPLETED',
        peopleCount: result.peopleCount ?? null,
        imageQualityScore: result.imageQualityScore ?? null,
        summary: result.summary ?? null,
        errorMessage: null,
        completedAt: now(),
      }
      if (result.results != null) data.results = result.results
      const completed = await db.analysis.updateMany({
        where: { id: analysisId, status: 'PROCESSING' },
        data,
      })
      return completed.count === 1
    } catch (error) {
      await db.analysis.updateMany({
        where: { id: analysisId, status: 'PROCESSING' },
        data: {
          status: 'FAILED',
          errorMessage: error.code === 'ANALYSIS_PROCESSOR_UNAVAILABLE'
            ? PROCESSOR_UNAVAILABLE_MESSAGE
            : PROCESSING_FAILURE_MESSAGE,
          completedAt: now(),
        },
      })
      return false
    }
  }

  function enqueue(analysisId) {
    schedule(() => {
      void process(analysisId).catch(() => {
        // Keep background database failures out of request responses and logs.
        console.error('Could not persist the analysis lifecycle state')
      })
    })
  }

  return { enqueue, process }
}

module.exports = {
  PROCESSING_FAILURE_MESSAGE,
  PROCESSOR_UNAVAILABLE_MESSAGE,
  createAnalysisProcessingService,
  validateProcessorResult,
}
