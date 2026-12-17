import jwt from 'jsonwebtoken';

export function requireAdmin(req, res, next) {
  const token = req.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return res.status(401).json({ error: 'Sign in to continue.' });
  try {
    req.admin = jwt.verify(token, process.env.JWT_SECRET || 'development-only-change-me');
    return next();
  } catch {
    return res.status(401).json({ error: 'Your session expired. Sign in again.' });
  }
}
