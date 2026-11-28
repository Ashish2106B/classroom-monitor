const express = require('express')
const multer = require('multer')
const fs = require('node:fs/promises')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const { pipeline } = require('node:stream')
const { UserRole } = require('../generated/prisma-cjs/enums.cjs')
const authenticate = require('../middleware/authenticate')
const authorizeRoles = require('../middleware/authorize-roles')
const {
  getImageFile,
  getImageMetadata,
  listSessionImages,
  requireAccessibleSession,
  uploadSessionImage,
} = require('../controllers/image.controller')
const {
  maximumImageFileSizeBytes,
  storageDirectory,
} = require('../services/image-storage')

function createUploadStorage(directory) {
  return {
    _handleFile(req, file, callback) {
      async function streamToUniqueFile() {
        await fs.mkdir(directory, { recursive: true, mode: 0o700 })
        for (let attempt = 0; attempt < 3; attempt += 1) {
          const filename = `${randomUUID()}.upload`
          const filePath = path.join(directory, filename)
          let handle
          try {
            handle = await fs.open(filePath, 'wx', 0o600)
          } catch (error) {
            if (error.code === 'EEXIST') continue
            throw error
          }

          const output = handle.createWriteStream()
          pipeline(file.stream, output, async (error) => {
            if (error) {
              await fs.rm(filePath, { force: true }).catch(() => {})
              callback(error)
              return
            }
            callback(null, { destination: directory, filename, path: filePath, size: output.bytesWritten })
          })
          return
        }
        const error = new Error('Could not allocate a unique upload filename')
        error.code = 'EEXIST'
        throw error
      }

      streamToUniqueFile().catch(callback)
    },
    _removeFile(req, file, callback) {
      fs.rm(file.path, { force: true }).then(() => callback(null), callback)
    },
  }
}

const sessionImagesRouter = express.Router()
const imagesRouter = express.Router()
const requireUploadAccess = [
  authenticate,
  authorizeRoles(UserRole.ADMIN, UserRole.INSTITUTION_MANAGER),
]
// The existing /api/institution/test route grants MONITOR institution access. Image reads
// follow that precedent as read-only, institution-scoped access; MONITOR cannot upload.
const requireReadAccess = [
  authenticate,
  authorizeRoles(UserRole.ADMIN, UserRole.INSTITUTION_MANAGER, UserRole.MONITOR),
]

function publicError(status, message) {
  const error = new Error(message)
  error.status = status
  error.publicMessage = message
  return error
}

function createImageUploadParser(directory = storageDirectory) {
  const upload = multer({
    storage: createUploadStorage(directory),
    limits: {
      fileSize: maximumImageFileSizeBytes,
      files: 1,
      fields: 0,
      parts: 1,
      fieldNameSize: 100,
      headerPairs: 100,
    },
  })

  return function parseImageUpload(req, res, next) {
    upload.single('image')(req, res, (error) => {
      if (!error) return next()
      if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
        return next(publicError(413, 'Image exceeds the 10 MB upload limit'))
      }
      if (error instanceof multer.MulterError) {
        return next(publicError(400, 'Invalid multipart image upload'))
      }
      if (['EACCES', 'EIO', 'ENOSPC', 'ENOENT', 'EROFS'].includes(error.code)) {
        return next(publicError(500, 'Image upload could not be processed'))
      }
      return next(publicError(400, 'Malformed multipart image upload'))
    })
  }
}

const parseImageUpload = createImageUploadParser()

sessionImagesRouter.post(
  '/:sessionId/images',
  ...requireUploadAccess,
  requireAccessibleSession,
  parseImageUpload,
  uploadSessionImage,
)
sessionImagesRouter.get(
  '/:sessionId/images',
  ...requireReadAccess,
  listSessionImages,
)

imagesRouter.get('/:imageId/file', ...requireReadAccess, getImageFile)
imagesRouter.get('/:imageId', ...requireReadAccess, getImageMetadata)

module.exports = { createImageUploadParser, imagesRouter, parseImageUpload, sessionImagesRouter }
