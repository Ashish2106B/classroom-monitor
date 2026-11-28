const fs = require('node:fs/promises')
const fsConstants = require('node:fs').constants
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const sharp = require('sharp')

const storageDirectory = path.resolve(__dirname, '../../uploads')
const maximumImageFileSizeBytes = 10 * 1024 * 1024
const maximumImagePixelCount = 20_000_000
const imageTypes = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
}
const imageFormats = {
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
}
const pngCrcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  let crc = value
  for (let bit = 0; bit < 8; bit += 1) {
    crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0)
  }
  return crc >>> 0
})

function pngCrc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) {
    crc = (crc >>> 8) ^ pngCrcTable[(crc ^ byte) & 0xff]
  }
  return (crc ^ 0xffffffff) >>> 0
}

function hasCompleteImageContainer(buffer, format) {
  if (format === 'jpeg') {
    return buffer.length >= 4
      && buffer[0] === 0xff && buffer[1] === 0xd8
      && buffer[buffer.length - 2] === 0xff && buffer[buffer.length - 1] === 0xd9
  }

  if (format === 'png') {
    const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
    if (buffer.length < 8 || !buffer.subarray(0, 8).equals(signature)) return false

    let offset = 8
    let sawHeader = false
    let sawImageData = false
    while (offset < buffer.length) {
      if (buffer.length - offset < 12) return false
      const dataLength = buffer.readUInt32BE(offset)
      const chunkEnd = offset + 12 + dataLength
      if (!Number.isSafeInteger(chunkEnd) || chunkEnd > buffer.length) return false
      const chunkType = buffer.toString('ascii', offset + 4, offset + 8)
      const chunkData = buffer.subarray(offset + 8, offset + 8 + dataLength)
      const expectedCrc = buffer.readUInt32BE(offset + 8 + dataLength)
      if (pngCrc32(buffer.subarray(offset + 4, offset + 8 + dataLength)) !== expectedCrc) return false

      if (!sawHeader) {
        if (chunkType !== 'IHDR' || dataLength !== 13) return false
        sawHeader = true
      } else if (chunkType === 'IHDR') {
        return false
      }
      if (chunkType === 'IDAT') sawImageData = true
      if (chunkType === 'IEND') {
        return dataLength === 0 && sawImageData && chunkEnd === buffer.length
      }
      offset = chunkEnd
    }
    return false
  }

  if (format === 'webp') {
    if (
      buffer.length < 20
      || buffer.toString('ascii', 0, 4) !== 'RIFF'
      || buffer.toString('ascii', 8, 12) !== 'WEBP'
      || buffer.readUInt32LE(4) + 8 !== buffer.length
    ) return false

    let offset = 12
    let sawImageData = false
    while (offset < buffer.length) {
      if (buffer.length - offset < 8) return false
      const chunkType = buffer.toString('ascii', offset, offset + 4)
      const dataLength = buffer.readUInt32LE(offset + 4)
      const chunkEnd = offset + 8 + dataLength + (dataLength % 2)
      if (!Number.isSafeInteger(chunkEnd) || chunkEnd > buffer.length) return false
      if (['VP8 ', 'VP8L'].includes(chunkType) && dataLength > 0) sawImageData = true
      if (chunkType === 'ANMF') {
        const frameEnd = offset + 8 + dataLength
        let frameOffset = offset + 8 + 16
        if (frameOffset > frameEnd) return false
        while (frameOffset < frameEnd) {
          if (frameEnd - frameOffset < 8) return false
          const frameChunkType = buffer.toString('ascii', frameOffset, frameOffset + 4)
          const frameChunkLength = buffer.readUInt32LE(frameOffset + 4)
          const frameChunkEnd = frameOffset + 8 + frameChunkLength + (frameChunkLength % 2)
          if (!Number.isSafeInteger(frameChunkEnd) || frameChunkEnd > frameEnd) return false
          if (['VP8 ', 'VP8L'].includes(frameChunkType) && frameChunkLength > 0) sawImageData = true
          frameOffset = frameChunkEnd
        }
        if (frameOffset !== frameEnd) return false
      }
      offset = chunkEnd
    }
    return offset === buffer.length && sawImageData
  }

  return false
}

async function detectImageTypeFromFile(filePath, fileSizeBytes, claimedMimeType) {
  if (
    !Number.isSafeInteger(fileSizeBytes)
    || fileSizeBytes <= 0
    || fileSizeBytes > maximumImageFileSizeBytes
  ) return null

  const handle = await fs.open(filePath, 'r')
  let inputBuffer
  try {
    const stat = await handle.stat()
    if (!stat.isFile() || stat.size !== fileSizeBytes) return null
    inputBuffer = await handle.readFile()
  } finally {
    await handle.close()
  }

  const decoderOptions = {
    animated: true,
    failOn: 'warning',
    limitInputChannels: 4,
    limitInputPixels: maximumImagePixelCount,
    pages: -1,
    sequentialRead: true,
  }

  try {
    const metadata = await sharp(inputBuffer, decoderOptions).metadata()
    const mimeType = imageFormats[metadata.format]
    if (!mimeType || !imageTypes[mimeType]) return null
    if (!hasCompleteImageContainer(inputBuffer, metadata.format)) return null

    const width = metadata.width
    const frameHeight = metadata.pageHeight || metadata.height
    const frameCount = metadata.pages || 1
    const pixelCount = width * frameHeight * frameCount
    if (
      !Number.isSafeInteger(width) || width <= 0
      || !Number.isSafeInteger(frameHeight) || frameHeight <= 0
      || !Number.isSafeInteger(frameCount) || frameCount <= 0
      || !Number.isSafeInteger(pixelCount) || pixelCount > maximumImagePixelCount
    ) return null

    // stats() reads pixel data and forces a full decode; metadata() alone only checks headers.
    const decoded = await sharp(inputBuffer, decoderOptions).stats()
    if (!Array.isArray(decoded.channels) || decoded.channels.length === 0) return null
    if (claimedMimeType !== undefined && claimedMimeType !== mimeType) return null

    return { mimeType, extension: imageTypes[mimeType] }
  } catch {
    // Decoder errors contain implementation details; callers return a generic validation error.
    return null
  }
}

function sanitizeOriginalName(originalName) {
  if (typeof originalName !== 'string') return 'image'
  const basename = path.basename(originalName.replace(/\\/g, '/'))
  const cleaned = basename.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 255)
  return cleaned || 'image'
}

async function promoteUpload(temporaryPath, extension) {
  await fs.mkdir(storageDirectory, { recursive: true, mode: 0o700 })
  const resolvedTemporaryPath = path.resolve(temporaryPath)
  const temporaryName = path.basename(resolvedTemporaryPath)
  const temporaryPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.upload$/i
  if (path.dirname(resolvedTemporaryPath) !== storageDirectory || !temporaryPattern.test(temporaryName)) {
    throw new Error('Invalid temporary upload path')
  }
  await fs.chmod(resolvedTemporaryPath, 0o600)

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const storedName = `${randomUUID()}${extension}`
    const filePath = path.join(storageDirectory, storedName)
    let linked = false
    try {
      await fs.link(resolvedTemporaryPath, filePath)
      linked = true
      await fs.unlink(resolvedTemporaryPath)
      return { storedName, filePath }
    } catch (error) {
      if (linked) await fs.rm(filePath, { force: true }).catch(() => {})
      if (error.code === 'EEXIST') continue
      throw error
    }
  }

  const error = new Error('Could not allocate a unique image filename')
  error.code = 'EEXIST'
  throw error
}

async function storeImageAndCreateRecord(temporaryPath, extension, createRecord) {
  const storedFile = await promoteUpload(temporaryPath, extension)
  try {
    const record = await createRecord(storedFile)
    return { record, storedFile }
  } catch (error) {
    try {
      await removeStoredFile(storedFile.filePath)
    } catch {
      const cleanupError = new Error('Image file cleanup failed after metadata creation failed')
      cleanupError.code = 'IMAGE_STORAGE_CLEANUP_FAILED'
      throw cleanupError
    }
    throw error
  }
}

async function removeStoredFile(filePath) {
  const resolvedPath = path.resolve(filePath)
  if (path.dirname(resolvedPath) !== storageDirectory) return
  await fs.rm(resolvedPath, { force: true })
}

async function removeTemporaryUpload(filePath) {
  const resolvedPath = path.resolve(filePath)
  const temporaryPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.upload$/i
  if (path.dirname(resolvedPath) !== storageDirectory || !temporaryPattern.test(path.basename(resolvedPath))) return
  await fs.rm(resolvedPath, { force: true })
}

function resolveStoredImagePath(image) {
  const filenamePattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:jpg|png|webp)$/i
  const extension = imageTypes[image.mimeType]
  if (!extension || !filenamePattern.test(image.storedName)) return null
  if (!image.storedName.toLowerCase().endsWith(extension)) return null

  const expectedPath = path.resolve(storageDirectory, image.storedName)
  if (path.dirname(expectedPath) !== storageDirectory) return null
  if (path.resolve(image.filePath) !== expectedPath) return null
  return expectedPath
}

async function openStoredImage(filePath) {
  const noFollow = fsConstants.O_NOFOLLOW || 0
  const handle = await fs.open(filePath, fsConstants.O_RDONLY | noFollow)
  try {
    const stat = await handle.stat()
    if (!stat.isFile()) {
      await handle.close()
      return null
    }
    return { handle, stat }
  } catch (error) {
    await handle.close()
    throw error
  }
}

module.exports = {
  detectImageTypeFromFile,
  maximumImageFileSizeBytes,
  maximumImagePixelCount,
  openStoredImage,
  promoteUpload,
  removeStoredFile,
  removeTemporaryUpload,
  resolveStoredImagePath,
  sanitizeOriginalName,
  storageDirectory,
  storeImageAndCreateRecord,
}
