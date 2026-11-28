const express = require('express')
const { UserRole } = require('../generated/prisma-cjs/enums.cjs')
const authenticate = require('../middleware/authenticate')
const authorizeRoles = require('../middleware/authorize-roles')
const {
  createInstitution,
  getInstitution,
  getMyInstitution,
  listInstitutions,
  updateInstitution,
  updateInstitutionStatus,
  updateMyInstitution,
} = require('../controllers/institution.controller')

const router = express.Router()
const requireAdmin = [authenticate, authorizeRoles(UserRole.ADMIN)]
const requireManager = [authenticate, authorizeRoles(UserRole.INSTITUTION_MANAGER)]
const requireAdminOrManager = [authenticate, authorizeRoles(UserRole.ADMIN, UserRole.INSTITUTION_MANAGER)]

router.get('/me', ...requireAdminOrManager, getMyInstitution)
router.patch('/me', ...requireManager, updateMyInstitution)
router.post('/', ...requireAdmin, createInstitution)
router.get('/', ...requireAdmin, listInstitutions)
router.get('/:id', ...requireAdmin, getInstitution)
router.patch('/:id/status', ...requireAdmin, updateInstitutionStatus)
router.patch('/:id', ...requireAdmin, updateInstitution)

module.exports = router
