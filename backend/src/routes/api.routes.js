const express = require('express')

const router = express.Router()

router.get('/', (req, res) => {
  res.json({ message: 'Classroom Monitoring System API is running.' })
})

module.exports = router
