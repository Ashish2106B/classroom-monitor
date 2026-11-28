const cors = require('cors')
const express = require('express')
const apiRoutes = require('./routes/api.routes')
const healthRoutes = require('./routes/health.routes')
const authRoutes = require('./routes/auth.routes')
const errorHandler = require('./middleware/error-handler')
const notFoundHandler = require('./middleware/not-found')

const app = express()
const allowedOrigins = (process.env.FRONTEND_ORIGIN || 'http://localhost:5173,http://127.0.0.1:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

app.use(cors({ origin: allowedOrigins }))
app.use(express.json({ limit: '10kb' }))
app.use('/api', healthRoutes)
app.use('/api', apiRoutes)
app.use('/api/auth', authRoutes)
app.use('/api', notFoundHandler)
app.use(errorHandler)

module.exports = app
