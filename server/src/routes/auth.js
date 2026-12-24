import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { validate } from '../middleware/validate.js';
import { registerBody, loginBody } from '../schemas.js';
import { users } from '../repo.js';
import { hashPassword, verifyPassword, DUMMY_HASH } from '../utils/password.js';
import { HttpError, asyncHandler } from '../utils/httpError.js';

export function authRoutes({ db, auth }) {
  const r = Router();
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000, limit: 15, standardHeaders: 'draft-7', legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Too many attempts. Try again in a few minutes.' } },
  });

  r.post('/register', limiter, validate({ body: registerBody }), asyncHandler(async (req, res) => {
    const { email, password } = req.valid.body;
    if (users.byEmail(db, email)) throw new HttpError(409, 'EMAIL_TAKEN', 'An account with this email already exists.');
    const id = users.create(db, email, await hashPassword(password));
    auth.setSession(res, { id });
    res.status(201).json({ user: { id, email } });
  }));

  r.post('/login', limiter, validate({ body: loginBody }), asyncHandler(async (req, res) => {
    const { email, password } = req.valid.body;
    const user = users.byEmail(db, email);
    // Always run a hash comparison so response time doesn't reveal whether the email exists.
    const ok = await verifyPassword(password, user?.password_hash ?? DUMMY_HASH);
    if (!user || !ok) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.');
    auth.setSession(res, user);
    res.json({ user: { id: user.id, email: user.email } });
  }));

  r.post('/logout', (_req, res) => { auth.clearSession(res); res.status(204).end(); });

  r.get('/me', auth.requireAuth, (req, res) => {
    const user = users.byId(db, req.user.id);
    if (!user) { auth.clearSession(res); throw new HttpError(401, 'UNAUTHENTICATED', 'Please sign in to continue.'); }
    res.json({ user: { id: user.id, email: user.email } });
  });

  return r;
}
