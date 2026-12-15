import jwt from 'jsonwebtoken';
import AppError from '../utils/AppError.js';
import asyncHandler from '../utils/asyncHandler.js';
import { findUserById } from '../models/userModel.js';

export const authenticate = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');

  if (scheme !== 'Bearer' || !token) {
    throw new AppError('Please log in first.', 401);
  }

  let payload;
  try {
    payload = jwt.verify(token, process.env.JWT_SECRET);
  } catch (error) {
    throw new AppError('Your session is invalid or has expired. Please log in again.', 401);
  }

  const user = await findUserById(payload.id);
  if (!user || !user.is_active) {
    throw new AppError('This account is no longer active.', 401);
  }

  req.user = user;
  next();
});

export const authorize = (...allowedRoles) => (req, res, next) => {
  const hasRole = req.user.roles.some((role) => allowedRoles.includes(role));

  if (!hasRole) {
    throw new AppError('You do not have permission to do that.', 403);
  }

  next();
};