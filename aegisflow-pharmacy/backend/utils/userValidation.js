import AppError from './AppError.js';

export const VALID_ROLES = ['admin', 'pharmacist', 'cashier'];

export const checkNewUserFields = ({ fullName, username, password }) => {
  if (!fullName || !username || !password) {
    throw new AppError('Full name, username and password are required.', 400);
  }

  if (password.length < 8) {
    throw new AppError('Password must be at least 8 characters.', 400);
  }
};

export const checkRoles = (roles, ppbRegNo) => {
  if (!Array.isArray(roles) || roles.length === 0) {
    throw new AppError('Choose at least one role.', 400);
  }

  const unknownRoles = roles.filter((role) => !VALID_ROLES.includes(role));
  if (unknownRoles.length > 0) {
    throw new AppError(`Unknown role: ${unknownRoles.join(', ')}`, 400);
  }

  if (roles.includes('pharmacist') && !ppbRegNo) {
    throw new AppError('A pharmacist must have a PPB registration number.', 400);
  }
};