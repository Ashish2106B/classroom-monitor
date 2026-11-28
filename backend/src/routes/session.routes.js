const express = require('express')
const { UserRole } = require('../generated/prisma-cjs/enums.cjs')
const authenticate = require('../middleware/authenticate')
const authorizeRoles = require('../middleware/authorize-roles')
const {
  createSession,
  deleteSession,
  getSession,
  listSessions,
  updateSession,
} = require('../controllers/session.controller')

const router = express.Router()
const requireSessionAccess = [
  authenticate,
  authorizeRoles(UserRole.ADMIN, UserRole.INSTITUTION_MANAGER),
]

router.post('/', ...requireSessionAccess, createSession)
router.get('/', ...requireSessionAccess, listSessions)
router.get('/:id', ...requireSessionAccess, getSession)
router.patch('/:id', ...requireSessionAccess, updateSession)
router.delete('/:id', ...requireSessionAccess, deleteSession)

module.exports = router
