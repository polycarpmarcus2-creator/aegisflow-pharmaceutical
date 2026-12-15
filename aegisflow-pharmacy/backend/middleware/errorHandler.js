export const notFound = (req, res) => {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
};

export const errorHandler = (err, req, res, next) => {

  if (err.code === '23505') {
    return res.status(409).json({ message: 'That value already exists.' });
  }

  const status = err.statusCode || 500;

  if (status === 500) {
    console.error(err);
    return res.status(500).json({ message: 'Something went wrong on the server.' });
  }

  res.status(status).json({ message: err.message });
};