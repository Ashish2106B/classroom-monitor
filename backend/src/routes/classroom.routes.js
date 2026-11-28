const express = require('express')
const { UserRole } = require('../generated/prisma-cjs/enums.cjs')
const authenticate = require('../middleware/authenticate')
const authorizeRoles = require('../middleware/authorize-roles')
const {
  createClassroom,
  deleteClassroom,
  getClassroom,
  listClassrooms,
  updateClassroom,
} = require('../controllers/classroom.controller')

const router = express.Router()
const requireClassroomAccess = [
  authenticate,
  authorizeRoles(UserRole.ADMIN, UserRole.INSTITUTION_MANAGER),
]

router.post('/', ...requireClassroomAccess, createClassroom)
router.get('/', ...requireClassroomAccess, listClassrooms)
router.get('/:id', ...requireClassroomAccess, getClassroom)
router.patch('/:id', ...requireClassroomAccess, updateClassroom)
router.delete('/:id', ...requireClassroomAccess, deleteClassroom)

module.exports = router
