import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import asyncHandler from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';
import { checkNewUserFields, checkRoles } from '../utils/userValidation.js';
import { countUsers, createUser, findUserByUsername } from '../models/userModel.js';

const signToken = (user) =>
  jwt.sign({ id: user.id }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || '12h',
  });

export const setup = asyncHandler(async (req, res) => {
  if ((await countUsers()) > 0) {
    throw new AppError('Setup is already done. Please log in.', 403);
  }

  const { fullName, username, password, ppbRegNo } = req.body;
  const roles = req.body.roles || ['admin', 'cashier'];

  checkNewUserFields({ fullName, username, password });
  checkRoles(roles, ppbRegNo);

  if (!roles.includes('admin')) {
    throw new AppError('The first user must be an admin.', 400);
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await createUser({ fullName, username, passwordHash, roles, ppbRegNo });

  res.status(201).json({ token: signToken(user), user });
});

export const login = asyncHandler(async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    throw new AppError('Username and password are required.', 400);
  }

  const user = await findUserByUsername(username);
  const passwordMatches = user && (await bcrypt.compare(password, user.password_hash));

  if (!passwordMatches) {
    throw new AppError('Wrong username or password.', 401);
  }

  if (!user.is_active) {
    throw new AppError('This account has been deactivated. Ask the admin.', 403);
  }

  const { password_hash, ...safeUser } = user;
  res.json({ token: signToken(user), user: safeUser });
});

export const me = asyncHandler(async (req, res) => {
  res.json({ user: req.user });
});