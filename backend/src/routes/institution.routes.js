const express = require('express')
const { UserRole } = require('../generated/prisma-cjs/enums.cjs')
const authenticate = require('../middleware/authenticate')
const authorizeRoles = require('../middleware/authorize-roles')
const {
  createInstitution,
  getInstitution,
  listInstitutions,
  updateInstitution,
  updateInstitutionStatus,
} = require('../controllers/institution.controller')

const router = express.Router()
const requireAdmin = [authenticate, authorizeRoles(UserRole.ADMIN)]

router.post('/', ...requireAdmin, createInstitution)
router.get('/', ...requireAdmin, listInstitutions)
router.get('/:id', ...requireAdmin, getInstitution)
router.patch('/:id/status', ...requireAdmin, updateInstitutionStatus)
router.patch('/:id', ...requireAdmin, updateInstitution)

module.exports = router
