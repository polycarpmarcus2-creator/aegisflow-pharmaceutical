import bcrypt from 'bcryptjs';
import asyncHandler from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';
import { checkNewUserFields, checkRoles } from '../utils/userValidation.js';
import { createUser, findUserById, listUsers, updateUser } from '../models/userModel.js';

export const getUsers = asyncHandler(async (req, res) => {
  const users = await listUsers();
  res.json({ users });
});

export const createStaff = asyncHandler(async (req, res) => {
  const { fullName, username, password, ppbRegNo } = req.body;
  const roles = req.body.roles || ['cashier'];

  checkNewUserFields({ fullName, username, password });
  checkRoles(roles, ppbRegNo);

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await createUser({ fullName, username, passwordHash, roles, ppbRegNo });

  res.status(201).json({ user });
});

export const updateStaff = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const { fullName, roles, ppbRegNo, isActive } = req.body;

  const existing = await findUserById(id);
  if (!existing) {
    throw new AppError('User not found.', 404);
  }

  if (roles !== undefined) {
    checkRoles(roles, ppbRegNo ?? existing.ppb_reg_no);
  }

  const isEditingSelf = req.user.id === id;
  const removingOwnAdminRole = roles !== undefined && !roles.includes('admin');
  const deactivatingSelf = isActive === false;

  if (isEditingSelf && (removingOwnAdminRole || deactivatingSelf)) {
    throw new AppError('You cannot remove your own admin access or deactivate yourself.', 400);
  }

  const user = await updateUser(id, { fullName, roles, ppbRegNo, isActive });
  res.json({ user });
});