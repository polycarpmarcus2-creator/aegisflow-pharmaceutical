import { addAuditLog } from '../models/adminModel.js';

const SECRET = /password|token|secret|^pin$/i;

const hideSecrets = (body) =>
  Object.fromEntries(
    Object.entries(body ?? {}).map(([key, value]) => [key, SECRET.test(key) ? '[hidden]' : value])
  );


const auditTrail = (req, res, next) => {
  const path = req.originalUrl.split('?')[0];
  const body = req.body;

  res.on('finish', () => {
    if (req.method === 'GET' || res.statusCode >= 400 || !req.user) return;

    const parts = path.split('/').filter(Boolean);
    const id = parts.find((part) => /^\d{1,9}$/.test(part));

    addAuditLog({
      userId: req.user.id,
      action: `${req.method} ${path}`.slice(0, 50),
      entityType: (parts[1] ?? '').slice(0, 30),
      entityId: id ? Number(id) : null,
      details: hideSecrets(body),
      ip: (req.ip ?? '').slice(0, 45),
    }).catch((error) => console.error('Audit log failed:', error.message));
  });

  next();
};

export default auditTrail;