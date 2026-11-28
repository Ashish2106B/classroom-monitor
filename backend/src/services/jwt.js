const jwt = require('jsonwebtoken')

const minimumSecretBytes = 32

function getJwtSecret() {
  const secret = process.env.JWT_SECRET

  if (
    typeof secret !== 'string'
    || Buffer.byteLength(secret, 'utf8') < minimumSecretBytes
    || secret.toUpperCase().includes('REPLACE_WITH')
  ) {
    throw new Error('JWT_SECRET must be configured with at least 32 random bytes')
  }

  return secret
}

function createAccessToken(user) {
  const expiresIn = process.env.JWT_EXPIRES_IN
  if (typeof expiresIn !== 'string' || expiresIn.trim().length === 0) {
    throw new Error('JWT_EXPIRES_IN must be configured')
  }

  return jwt.sign(
    {
      userId: user.id,
      role: user.role,
      institutionId: user.institutionId,
    },
    getJwtSecret(),
    {
      algorithm: 'HS256',
      expiresIn,
    },
  )
}

module.exports = { createAccessToken, getJwtSecret }
