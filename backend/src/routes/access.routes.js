const express = require('express')
const { UserRole } = require('../generated/prisma-cjs/enums.cjs')
const authenticate = require('../middleware/authenticate')
const authorizeRoles = require('../middleware/authorize-roles')

const router = express.Router()

router.get('/admin/test', authenticate, authorizeRoles(UserRole.ADMIN), (req, res) => {
  res.json({
    success: true,
    message: 'Admin access granted',
    data: { userId: req.user.userId, role: req.user.role },
  })
})

router.get('/institution/test', authenticate, authorizeRoles(UserRole.INSTITUTION_MANAGER, UserRole.MONITOR), (req, res) => {
  res.json({
    success: true,
    message: 'Institution access granted',
    data: { userId: req.user.userId, role: req.user.role },
  })
})

module.exports = router
