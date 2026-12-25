import { Router } from 'express';
import { body, validationResult } from 'express-validator';
import { rateLimit } from 'express-rate-limit';
import { randomUUID } from 'node:crypto';
import nodemailer from 'nodemailer';
import { db, getSiteState } from '../db.js';

const router = Router();
const limiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 6,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: 'Too many messages. Please try again later.' },
});
function transporter() {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASSWORD) return null;
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: process.env.SMTP_SECURE === 'true',
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
  });
}
router.post(
  '/',
  limiter,
  body('type').isIn(['project', 'hire']),
  body('name').trim().isLength({ min: 1, max: 100 }),
  body('email').trim().isEmail().normalizeEmail(),
  body('websiteUrl').optional({ values: 'falsy' }).isLength({ max: 0 }),
  body('details').isObject(),
  async (req, res, next) => {
    try {
      if (req.body.websiteUrl) return res.status(202).json({ ok: true });
      if (!validationResult(req).isEmpty())
        return res.status(400).json({ error: 'Check the required fields and try again.' });
      const state = await getSiteState();
      const allowed =
        req.body.type === 'project'
          ? ['projectType', 'budget', 'timeline', 'description']
          : ['company', 'role', 'employmentType', 'message'];
      const details = Object.fromEntries(
        allowed
          .filter((key) => typeof req.body.details[key] === 'string')
          .map((key) => [key, req.body.details[key].trim().slice(0, 2500)]),
      );
      if (Object.values(details).some((value) => !value))
        return res.status(400).json({ error: 'Complete all required fields.' });
      const subject = req.body.type === 'project' ? 'New project discussion' : 'New hiring inquiry';
      const text = [
        `Type: ${req.body.type}`,
        `Name: ${req.body.name}`,
        `Email: ${req.body.email}`,
        ...Object.entries(details).map(([key, value]) => `${key}: ${value}`),
      ].join('\n');
      const id = randomUUID();
      await db
        .prepare('INSERT INTO messages (id,kind,name,email,body) VALUES (?,?,?,?,?)')
        .run(id, req.body.type, req.body.name, req.body.email, text);
      let emailSent = false;
      const mailer = transporter();
      const recipient = process.env.CONTACT_TO || state.profile?.email;
      if (mailer && recipient) {
        try {
          await mailer.sendMail({
            from: process.env.SMTP_FROM || process.env.SMTP_USER,
            to: recipient,
            replyTo: req.body.email,
            subject,
            text,
          });
          emailSent = true;
        } catch (mailError) {
          console.error('Contact mail delivery failed:', mailError.message);
        }
      }
      return res.status(201).json({ ok: true, emailSent });
    } catch (error) {
      return next(error);
    }
  },
);
export default router;
