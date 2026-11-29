const express = require('express')
const { UserRole } = require('../generated/prisma-cjs/enums.cjs')
const authenticate = require('../middleware/authenticate')
const authorizeRoles = require('../middleware/authorize-roles')
const { getAnalysis } = require('../controllers/analysis.controller')

const router = express.Router()
router.get('/:analysisId', authenticate, authorizeRoles(UserRole.ADMIN, UserRole.INSTITUTION_MANAGER), getAnalysis)

module.exports = router
