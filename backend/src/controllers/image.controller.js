const prisma = require('../db')
const { UserRole } = require('../generated/prisma-cjs/enums.cjs')
const { getSessionAccessScope, lockSessionRow } = require('../services/session-access')
const {
  detectImageTypeFromFile,
  openStoredImage,
  removeStoredFile,
  removeTemporaryUpload,
  resolveStoredImagePath,
  sanitizeOriginalName,
  storeImageAndCreateRecord,
} = require('../services/image-storage')
const { validateSessionId } = require('../validators/session.validation')
const { validateImageId } = require('../validators/image.validation')

const imageMetadataSelect = {
  id: true,
  originalName: true,
  mimeType: true,
  fileSizeBytes: true,
  uploadedAt: true,
  sessionId: true,
}

function publicError(status, message) {
  const error = new Error(message)
  error.status = status
  error.publicMessage = message
  return error
}

function imageReadScope(user) {
  return getSessionAccessScope(user, { allowMonitor: true })
}

function scopedImageWhere(id, scope) {
  return {
    id,
    ...(scope.classroom ? { session: { classroom: scope.classroom } } : {}),
  }
}

async function requireAccessibleSession(req, res, next) {
  try {
    const scope = imageReadScope(req.user)
    const sessionId = validateSessionId(req.params.sessionId)
    const session = await prisma.trainingSession.findFirst({
      where: { id: sessionId, ...scope },
      select: { id: true, classroomId: true },
    })
    if (!session) throw publicError(404, 'Training session not found')

    return next()
  } catch (error) {
    return next(error)
  }
}

async function uploadSessionImage(req, res, next) {
  let storedFile
  try {
    if (!req.file) throw publicError(400, 'An image file is required')
    const detectedType = await detectImageTypeFromFile(
      req.file.path,
      req.file.size,
      req.file.mimetype,
    )
    if (!detectedType) {
      throw publicError(400, 'File content must be a valid JPEG, PNG, or WebP image')
    }

    const sessionId = validateSessionId(req.params.sessionId)
    const scope = getSessionAccessScope(req.user)
    const image = await prisma.$transaction(async (tx) => {
      if (req.user.role === UserRole.INSTITUTION_MANAGER) await lockSessionRow(tx, sessionId)

      const session = await tx.trainingSession.findFirst({
        where: { id: sessionId, ...scope },
        select: { id: true },
      })
      if (!session) throw publicError(404, 'Training session not found')

      const persisted = await storeImageAndCreateRecord(
        req.file.path,
        detectedType.extension,
        (storedImage) => {
          storedFile = storedImage
          return tx.image.create({
            data: {
              originalName: sanitizeOriginalName(req.file.originalname),
              storedName: storedImage.storedName,
              filePath: storedImage.filePath,
              mimeType: detectedType.mimeType,
              fileSizeBytes: req.file.size,
              sessionId,
              uploadedById: req.user.userId,
            },
            select: imageMetadataSelect,
          })
        },
      )
      storedFile = persisted.storedFile
      return persisted.record
    })

    return res.status(201).json({
      success: true,
      message: 'Image uploaded successfully',
      data: image,
    })
  } catch (error) {
    let cleanupFailed = false
    if (storedFile) {
      try { await removeStoredFile(storedFile.filePath) } catch { cleanupFailed = true }
    }
    if (req.file?.path) {
      try { await removeTemporaryUpload(req.file.path) } catch { cleanupFailed = true }
    }
    if (cleanupFailed || error.code === 'IMAGE_STORAGE_CLEANUP_FAILED') {
      return next(publicError(500, 'Image upload failed while cleaning temporary storage'))
    }
    if (error.code === 'P2003') return next(publicError(404, 'Training session not found'))
    if (['EACCES', 'EBADF', 'EIO', 'ENOSPC', 'ENOENT', 'EROFS'].includes(error.code)) {
      return next(publicError(500, 'Image upload could not be processed'))
    }
    return next(error)
  }
}

async function listSessionImages(req, res, next) {
  try {
    const scope = imageReadScope(req.user)
    const sessionId = validateSessionId(req.params.sessionId)
    const images = await prisma.$transaction(async (tx) => {
      const session = await tx.trainingSession.findFirst({
        where: { id: sessionId, ...scope },
        select: { id: true },
      })
      if (!session) throw publicError(404, 'Training session not found')

      return tx.image.findMany({
        where: {
          sessionId,
          ...(scope.classroom ? { session: { classroom: scope.classroom } } : {}),
        },
        select: imageMetadataSelect,
        orderBy: [{ uploadedAt: 'desc' }, { id: 'asc' }],
      })
    }, { isolationLevel: 'RepeatableRead' })
    return res.status(200).json({
      success: true,
      message: 'Images retrieved successfully',
      data: images,
    })
  } catch (error) {
    return next(error)
  }
}

async function getImageRecord(req, scope) {
  const imageId = validateImageId(req.params.imageId)
  const image = await prisma.image.findFirst({
    where: scopedImageWhere(imageId, scope),
    select: {
      ...imageMetadataSelect,
      storedName: true,
      filePath: true,
    },
  })
  if (!image) throw publicError(404, 'Image not found')
  return image
}

function publicImageMetadata(image) {
  const { storedName, filePath, ...metadata } = image
  return metadata
}

async function getImageMetadata(req, res, next) {
  try {
    const scope = imageReadScope(req.user)
    const image = await getImageRecord(req, scope)
    return res.status(200).json({
      success: true,
      message: 'Image retrieved successfully',
      data: publicImageMetadata(image),
    })
  } catch (error) {
    return next(error)
  }
}

async function getImageFile(req, res, next) {
  let handle
  try {
    const scope = imageReadScope(req.user)
    const image = await getImageRecord(req, scope)
    const filePath = resolveStoredImagePath(image)
    if (!filePath) throw publicError(404, 'Image file not found')

    const stored = await openStoredImage(filePath)
    if (!stored) throw publicError(404, 'Image file not found')
    handle = stored.handle

    const extension = image.mimeType === 'image/jpeg' ? 'jpg'
      : image.mimeType === 'image/png' ? 'png' : 'webp'
    res.status(200)
    res.setHeader('Content-Type', image.mimeType)
    res.setHeader('Content-Length', stored.stat.size)
    res.setHeader('Content-Disposition', `inline; filename="image-${image.id}.${extension}"`)
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cache-Control', 'private, no-store')

    const stream = handle.createReadStream()
    handle = undefined
    stream.on('error', () => {
      if (!res.headersSent) return next(publicError(404, 'Image file not found'))
      return res.destroy()
    })
    return stream.pipe(res)
  } catch (error) {
    if (handle) await handle.close().catch(() => {})
    if (error.code === 'ENOENT' || error.code === 'ELOOP') {
      return next(publicError(404, 'Image file not found'))
    }
    if (['EACCES', 'EBADF', 'EIO', 'EISDIR'].includes(error.code)) {
      return next(publicError(500, 'Image file could not be retrieved'))
    }
    return next(error)
  }
}

module.exports = {
  getImageFile,
  getImageMetadata,
  listSessionImages,
  requireAccessibleSession,
  uploadSessionImage,
}
