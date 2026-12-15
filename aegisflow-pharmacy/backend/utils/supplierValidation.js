import AppError from './AppError.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const checkSupplierFields = (data, { isNew = false } = {}) => {
  if (isNew && (typeof data.name !== 'string' || !data.name.trim())) {
    throw new AppError('Supplier name is required.', 400);
  }

  if (data.name !== undefined && (typeof data.name !== 'string' || !data.name.trim())) {
    throw new AppError('Supplier name cannot be empty.', 400);
  }

  if (data.name !== undefined && data.name.trim().length > 150) {
    throw new AppError('Supplier name is too long (150 characters at most).', 400);
  }

  if (data.phone !== undefined && data.phone !== null) {
    if (typeof data.phone !== 'string' || data.phone.trim().length > 30) {
      throw new AppError('Phone must be text of 30 characters at most.', 400);
    }
  }

  if (data.email !== undefined && data.email !== null && data.email !== '') {
    if (typeof data.email !== 'string' || !EMAIL_PATTERN.test(data.email.trim())) {
      throw new AppError('Email is not valid.', 400);
    }
  }

  if (data.isActive !== undefined && typeof data.isActive !== 'boolean') {
    throw new AppError('isActive must be true or false.', 400);
  }
};

export const cleanSupplierData = (data) => ({
  name: typeof data.name === 'string' ? data.name.trim() : undefined,
  phone: typeof data.phone === 'string' ? data.phone.trim() : undefined,
  email: typeof data.email === 'string' ? data.email.trim() : undefined,
  address: typeof data.address === 'string' ? data.address.trim() : undefined,
  isActive: data.isActive,
});