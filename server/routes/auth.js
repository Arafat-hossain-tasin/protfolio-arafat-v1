import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { body, validationResult } from 'express-validator';
import { rateLimit } from 'express-rate-limit';
import { db } from '../db.js';

const router = Router();
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 8, standardHeaders: 'draft-8', legacyHeaders: false, message: { error: 'Too many sign-in attempts. Try again later.' } });
router.post('/login', loginLimiter,
  body('email').trim().isEmail().normalizeEmail(),
  body('password').isString().isLength({ min: 8, max: 200 }),
  async (req, res, next) => {
    try {
      const errors = validationResult(req);
      if (!errors.isEmpty()) return res.status(400).json({ error: 'Enter a valid email and password.' });
      const admin = db.prepare('SELECT id,email,password_hash FROM admins WHERE email=?').get(req.body.email.toLowerCase());
      const valid = admin && await bcrypt.compare(req.body.password, admin.password_hash);
      if (!valid) return res.status(401).json({ error: 'Email or password is incorrect.' });
      const token = jwt.sign({ sub: String(admin.id), email: admin.email }, process.env.JWT_SECRET || 'development-only-change-me', { expiresIn: '8h', issuer: 'arafat-portfolio' });
      return res.json({ token, expiresIn: 28800 });
    } catch (error) { return next(error); }
  });
export default router;
