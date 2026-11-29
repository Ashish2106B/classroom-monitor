const prisma = require('../db')
const { createAnalysisProcessingService } = require('./analysis-processing-core')

// No YOLO/OpenCV processor is present in this repository yet. The service
// boundary persists that fact as FAILED instead of inventing measurements.
const processingService = createAnalysisProcessingService({ db: prisma })

module.exports = {
  enqueueAnalysis: processingService.enqueue,
  processAnalysis: processingService.process,
}
