const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { after, before, test } = require('node:test')
const express = require('express')
const sharp = require('sharp')
const errorHandler = require('../src/middleware/error-handler')
const { createImageUploadParser } = require('../src/routes/image.routes')
const {
  detectImageTypeFromFile,
  maximumImageFileSizeBytes,
  maximumImagePixelCount,
} = require('../src/services/image-storage')

let temporaryDirectory
let temporaryStorageDirectory
const files = {}

async function writeFixture(name, contents) {
  const filePath = path.join(temporaryDirectory, name)
  await fs.writeFile(filePath, contents)
  return { filePath, size: contents.length }
}

before(async () => {
  temporaryDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'classroom-image-validation-'))
  temporaryStorageDirectory = await fs.mkdtemp(path.join(os.tmpdir(), 'classroom-image-validation-storage-'))
  const input = { create: { width: 8, height: 6, channels: 3, background: '#3579b1' } }
  files.jpeg = await writeFixture('valid.jpeg', await sharp(input).jpeg().toBuffer())
  files.png = await writeFixture('valid.png', await sharp(input).png().toBuffer())
  files.webp = await writeFixture('valid.webp', await sharp(input).webp().toBuffer())
  files.tiff = await writeFixture('unsupported.tiff', await sharp(input).tiff().toBuffer())

  const jpegBytes = await fs.readFile(files.jpeg.filePath)
  const jpegSos = jpegBytes.indexOf(Buffer.from([0xff, 0xda]))
  assert.notEqual(jpegSos, -1)
  const corruptedJpeg = Buffer.from(jpegBytes)
  corruptedJpeg[jpegSos + 1] = 0xdb
  files.corruptedJpeg = await writeFixture('corrupted.jpeg', corruptedJpeg)
  files.truncatedPng = await writeFixture('truncated.png', (await fs.readFile(files.png.filePath)).subarray(0, -8))

  const pngBytes = Buffer.from(await fs.readFile(files.png.filePath))
  pngBytes[29] ^= 0xff
  files.invalidPngChunk = await writeFixture('invalid-chunk.png', pngBytes)

  const webpBytes = Buffer.from(await fs.readFile(files.webp.filePath))
  const webpChunk = webpBytes.indexOf(Buffer.from('VP8 '))
  assert.notEqual(webpChunk, -1)
  webpBytes.write('VP9 ', webpChunk, 'ascii')
  files.invalidWebp = await writeFixture('invalid.webp', webpBytes)

  files.randomBytes = await writeFixture('random.jpg', Buffer.from('not an image file'))
  files.truncatedJpeg = await writeFixture('truncated.jpeg', jpegBytes.subarray(0, -12))

  // Rewrite a real PNG's dimensions and IHDR CRC. The pixel cap should reject it
  // before decoding its intentionally small 8x6 image payload.
  const oversizedDimensions = Buffer.from(await fs.readFile(files.png.filePath))
  oversizedDimensions.writeUInt32BE(Math.floor(Math.sqrt(maximumImagePixelCount)) + 1, 16)
  oversizedDimensions.writeUInt32BE(Math.floor(Math.sqrt(maximumImagePixelCount)) + 1, 20)
  let crc = 0xffffffff
  for (let index = 12; index < 29; index += 1) {
    crc ^= oversizedDimensions[index]
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0)
    }
  }
  oversizedDimensions.writeUInt32BE((crc ^ 0xffffffff) >>> 0, 29)
  files.excessivePixels = await writeFixture('excessive-pixels.png', oversizedDimensions)

  const zeroWidth = Buffer.from(await fs.readFile(files.png.filePath))
  zeroWidth.writeUInt32BE(0, 16)
  crc = 0xffffffff
  for (let index = 12; index < 29; index += 1) {
    crc ^= zeroWidth[index]
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0)
    }
  }
  zeroWidth.writeUInt32BE((crc ^ 0xffffffff) >>> 0, 29)
  files.invalidDimensions = await writeFixture('invalid-dimensions.png', zeroWidth)

  files.oversized = await writeFixture(
    'oversized.bin',
    Buffer.alloc(maximumImageFileSizeBytes + 1),
  )
})

after(async () => {
  if (temporaryDirectory) await fs.rm(temporaryDirectory, { recursive: true, force: true })
  if (temporaryStorageDirectory) {
    await fs.rm(temporaryStorageDirectory, { recursive: true, force: true })
  }
})

test('fully decodes supported JPEG, PNG, and WebP images', async (t) => {
  for (const [format, mimeType, extension] of [
    ['jpeg', 'image/jpeg', '.jpg'],
    ['png', 'image/png', '.png'],
    ['webp', 'image/webp', '.webp'],
  ]) {
    await t.test(format, async () => {
      assert.deepEqual(
        await detectImageTypeFromFile(files[format].filePath, files[format].size, mimeType),
        { mimeType, extension },
      )
    })
  }
})

test('rejects malformed, corrupted, unsupported, and over-limit images', async () => {
  for (const [name, file, mimeType] of [
    ['random bytes', files.randomBytes, 'image/jpeg'],
    ['truncated PNG', files.truncatedPng, 'image/png'],
    ['truncated JPEG', files.truncatedJpeg, 'image/jpeg'],
    ['corrupted JPEG', files.corruptedJpeg, 'image/jpeg'],
    ['invalid PNG chunk', files.invalidPngChunk, 'image/png'],
    ['invalid WebP', files.invalidWebp, 'image/webp'],
    ['unsupported TIFF', files.tiff, 'image/tiff'],
    ['excessive pixels', files.excessivePixels, 'image/png'],
    ['invalid dimensions', files.invalidDimensions, 'image/png'],
  ]) {
    assert.equal(await detectImageTypeFromFile(file.filePath, file.size, mimeType), null, name)
  }
})

test('rejects a MIME mismatch and an upload larger than 10 MiB', async () => {
  assert.equal(
    await detectImageTypeFromFile(files.png.filePath, files.png.size, 'image/jpeg'),
    null,
  )
  assert.equal(
    await detectImageTypeFromFile(files.oversized.filePath, files.oversized.size, 'image/png'),
    null,
  )
})

test('Multer returns a safe 413 and removes an oversized temporary upload', async () => {
  const originalNodeEnv = process.env.NODE_ENV
  let server
  try {
    process.env.NODE_ENV = 'development'
    const app = express()
    app.post(
      '/api/sessions/test/images',
      createImageUploadParser(temporaryStorageDirectory),
      (req, res) => res.sendStatus(204),
    )
    app.use(errorHandler)
    server = app.listen(0, '127.0.0.1')
    await new Promise((resolve, reject) => {
      server.once('listening', resolve)
      server.once('error', reject)
    })

    const form = new FormData()
    form.append(
      'image',
      new Blob([Buffer.alloc(maximumImageFileSizeBytes + 1)], { type: 'image/jpeg' }),
      'oversized.jpg',
    )
    const response = await fetch(`http://127.0.0.1:${server.address().port}/api/sessions/test/images`, {
      method: 'POST',
      body: form,
    })
    const responseBody = await response.text()
    assert.equal(response.status, 413)
    assert.match(responseBody, /Image exceeds the 10 MB upload limit/)
    assert.doesNotMatch(responseBody, /stack|node_modules|\/Users\/|\/private\/|Error:/i)
  } finally {
    if (server?.listening) await new Promise((resolve) => server.close(resolve))
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV
    else process.env.NODE_ENV = originalNodeEnv

    const remainingTestFiles = await fs.readdir(temporaryStorageDirectory)
    assert.deepEqual(remainingTestFiles, [], 'isolated upload storage is clean after the request')
  }
})
