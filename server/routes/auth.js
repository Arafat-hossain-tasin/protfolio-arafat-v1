import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { signIn, signOut, authenticated, sessionExpiry } from '../middleware/auth.js';
import { body, validationResult } from 'express-validator';
import { rateLimit } from 'express-rate-limit';
import { db, adminEmail, configured, log } from '../db.js';

const router = Router();
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 8,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many sign-in attempts. Try again later.' },
});
router.get('/status', async (req, res) => {
  const expires = await sessionExpiry(req);
  res.json({ configured, signedIn: !!expires, expires });
});
router.post('/logout', async (req, res) => {
  if (await authenticated(req)) await log('Signed out');
  await signOut(req, res);
  res.json({ ok: true });
});
router.post(
  '/login',
  loginLimiter,
  body('email').trim().isEmail(),
  body('password').isString().isLength({ min: 8, max: 200 }),
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) return res.status(400).json({ error: 'Enter a valid email and password.' });
      const admin = await db
        .prepare('SELECT id,email,password_hash FROM admins WHERE email=?')
        .get(adminEmail || '');
      const valid =
        configured &&
        Buffer.byteLength(req.body.password) <= 72 &&
        (await bcrypt.compare(req.body.password, admin.password_hash)) &&
        req.body.email.toLowerCase() === adminEmail;
      if (!valid) return res.status(401).json({ error: 'Email or password is incorrect.' });
      await signIn(req, res);
      await log('Signed in');
      return res.json({ ok: true });
    } catch (error) {
      return next(error);
    }
  },
);
export default router;
