const express = require('express')

const router = express.Router()

router.get('/health', async (req, res) => {
  try {
    const prisma = require('../db')
    await prisma.$queryRaw`SELECT 1`

    return res.status(200).json({
      success: true,
      apiStatus: 'healthy',
      timestamp: new Date().toISOString(),
      database: { status: 'connected' },
    })
  } catch (error) {
    const response = {
      success: false,
      apiStatus: 'healthy',
      timestamp: new Date().toISOString(),
      database: { status: 'unavailable' },
      message: 'Database connection is unavailable',
    }

    if (process.env.NODE_ENV === 'development') {
      response.error = {
        name: error.name,
        details: error.message,
      }
    }

    return res.status(503).json(response)
  }
})

module.exports = router
