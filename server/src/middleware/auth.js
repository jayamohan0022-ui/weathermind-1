import jwt from 'jsonwebtoken';
import { HttpError } from '../utils/httpError.js';

export const COOKIE = 'wm_session';
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function createAuth(config) {
  const cookieOptions = {
    httpOnly: true,                 // not readable from JavaScript (mitigates XSS token theft)
    sameSite: 'strict',             // not sent on cross-site requests (mitigates CSRF)
    secure: config.isProd,          // HTTPS only in production
    maxAge: MAX_AGE_MS,
    path: '/',
  };

  const sign = (user) =>
    jwt.sign({ sub: String(user.id) }, config.JWT_SECRET, { algorithm: 'HS256', expiresIn: '7d' });

  function readUser(req) {
    const token = req.cookies?.[COOKIE];
    if (!token) return null;
    try {
      const payload = jwt.verify(token, config.JWT_SECRET, { algorithms: ['HS256'] });
      return { id: Number(payload.sub) };
    } catch {
      return null;
    }
  }

  return {
    setSession: (res, user) => res.cookie(COOKIE, sign(user), cookieOptions),
    clearSession: (res) => res.clearCookie(COOKIE, { ...cookieOptions, maxAge: undefined }),
    optionalAuth: (req, _res, next) => { req.user = readUser(req); next(); },
    requireAuth: (req, _res, next) => {
      req.user = readUser(req);
      if (!req.user) return next(new HttpError(401, 'UNAUTHENTICATED', 'Please sign in to continue.'));
      next();
    },
  };
}
