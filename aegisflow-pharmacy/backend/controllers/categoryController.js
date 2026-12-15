import asyncHandler from '../utils/asyncHandler.js';
import AppError from '../utils/AppError.js';
import {
  createCategory,
  deleteCategory,
  findCategoryById,
  listCategories,
  updateCategory,
} from '../models/categoryModel.js';

const cleanName = (name) => (typeof name === 'string' ? name.trim() : '');

export const getCategories = asyncHandler(async (req, res) => {
  const categories = await listCategories();
  res.json({ categories });
});

export const createNewCategory = asyncHandler(async (req, res) => {
  const name = cleanName(req.body.name);

  if (!name) {
    throw new AppError('Category name is required.', 400);
  }

  const category = await createCategory(name);
  res.status(201).json({ category });
});

export const renameCategory = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  const name = cleanName(req.body.name);

  if (!name) {
    throw new AppError('Category name is required.', 400);
  }

  const existing = await findCategoryById(id);
  if (!existing) {
    throw new AppError('Category not found.', 404);
  }

  const category = await updateCategory(id, name);
  res.json({ category });
});

export const removeCategory = asyncHandler(async (req, res) => {
  const id = Number(req.params.id);

  const deleted = await deleteCategory(id);
  if (!deleted) {
    throw new AppError('Category not found.', 404);
  }

  res.json({ message: 'Category deleted.' });
});