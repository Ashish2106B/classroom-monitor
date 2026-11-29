const prisma = require('../db')
const { AnalysisStatus, UserRole } = require('../generated/prisma-cjs/enums.cjs')
const { getSessionAccessScope, lockSessionRow } = require('../services/session-access')
const { enqueueAnalysis } = require('../services/analysis-processing')
const { analysisSelect, publicAnalysis } = require('../services/analysis-response')
const { validateAnalysisId, validateAnalysisRequest } = require('../validators/analysis.validation')
const { validateSessionId } = require('../validators/session.validation')

function publicError(status, message) {
  const error = new Error(message)
  error.status = status
  error.publicMessage = message
  return error
}

function scopedAnalysisWhere(id, scope) {
  return {
    id,
    ...(scope.classroom ? { image: { session: { classroom: scope.classroom } } } : {}),
  }
}

async function createSessionAnalyses(req, res, next) {
  const createdIds = []
  try {
    const sessionId = validateSessionId(req.params.sessionId)
    const requestedImageIds = validateAnalysisRequest(req.body ?? {})
    const scope = getSessionAccessScope(req.user)

    const analyses = await prisma.$transaction(async (tx) => {
      // This row lock serializes concurrent requests for the same session and
      // ensures manager authorization is checked against the current classroom.
      await lockSessionRow(tx, sessionId)
      const session = await tx.trainingSession.findFirst({
        where: { id: sessionId, ...scope },
        select: { id: true },
      })
      if (!session) throw publicError(404, 'Training session not found')

      const images = await tx.image.findMany({
        where: {
          sessionId,
          ...(requestedImageIds ? { id: { in: requestedImageIds } } : {}),
        },
        select: { id: true },
        orderBy: [{ uploadedAt: 'asc' }, { id: 'asc' }],
      })
      if (requestedImageIds && images.length !== requestedImageIds.length) {
        throw publicError(404, 'One or more images were not found in this session')
      }
      if (images.length === 0) {
        throw publicError(422, 'Upload at least one image before requesting analysis')
      }
      if (images.length > 100) {
        throw publicError(413, 'A maximum of 100 images can be analyzed per request')
      }

      const imageIds = images.map((image) => image.id)
      const activeAnalyses = await tx.analysis.findMany({
        where: {
          imageId: { in: imageIds },
          status: { in: [AnalysisStatus.PENDING, AnalysisStatus.PROCESSING] },
        },
        select: analysisSelect,
      })
      const activeImageIds = new Set(activeAnalyses.map((analysis) => analysis.imageId))
      const createdAnalyses = []
      for (const image of images) {
        if (activeImageIds.has(image.id)) continue
        const analysis = await tx.analysis.create({
          data: { imageId: image.id },
          select: analysisSelect,
        })
        createdIds.push(analysis.id)
        createdAnalyses.push(analysis)
      }
      return [...activeAnalyses, ...createdAnalyses]
    })

    for (const analysisId of createdIds) enqueueAnalysis(analysisId)
    return res.status(202).json({
      success: true,
      message: createdIds.length > 0
        ? 'Analysis queued; processing results are not available until a processor completes the job'
        : 'Analysis is already pending or processing for these images',
      data: analyses.map(publicAnalysis),
    })
  } catch (error) {
    return next(error)
  }
}

async function listSessionAnalyses(req, res, next) {
  try {
    const sessionId = validateSessionId(req.params.sessionId)
    const scope = getSessionAccessScope(req.user)
    const analyses = await prisma.$transaction(async (tx) => {
      if (req.user.role !== UserRole.ADMIN) await lockSessionRow(tx, sessionId)
      const session = await tx.trainingSession.findFirst({
        where: { id: sessionId, ...scope },
        select: { id: true },
      })
      if (!session) throw publicError(404, 'Training session not found')

      return tx.analysis.findMany({
        where: { image: { sessionId } },
        select: analysisSelect,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      })
    }, { isolationLevel: 'RepeatableRead' })
    return res.status(200).json({
      success: true,
      message: 'Session analyses retrieved successfully',
      data: analyses.map(publicAnalysis),
    })
  } catch (error) {
    return next(error)
  }
}

async function getAnalysis(req, res, next) {
  try {
    const analysisId = validateAnalysisId(req.params.analysisId)
    const scope = getSessionAccessScope(req.user)
    const analysis = await prisma.analysis.findFirst({
      where: scopedAnalysisWhere(analysisId, scope),
      select: analysisSelect,
    })
    if (!analysis) throw publicError(404, 'Analysis not found')

    return res.status(200).json({
      success: true,
      message: 'Analysis retrieved successfully',
      data: publicAnalysis(analysis),
    })
  } catch (error) {
    return next(error)
  }
}

module.exports = { createSessionAnalyses, getAnalysis, listSessionAnalyses, publicAnalysis }
