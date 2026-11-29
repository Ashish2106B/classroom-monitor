const express = require('express')
const { UserRole } = require('../generated/prisma-cjs/enums.cjs')
const authenticate = require('../middleware/authenticate')
const authorizeRoles = require('../middleware/authorize-roles')
const {
  createSessionAnalyses,
  listSessionAnalyses,
} = require('../controllers/analysis.controller')

const router = express.Router()
const requireAnalysisAccess = [
  authenticate,
  authorizeRoles(UserRole.ADMIN, UserRole.INSTITUTION_MANAGER),
]

router.post('/:sessionId/analyses', ...requireAnalysisAccess, createSessionAnalyses)
router.get('/:sessionId/analyses', ...requireAnalysisAccess, listSessionAnalyses)

module.exports = router
