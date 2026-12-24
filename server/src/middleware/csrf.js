import { HttpError } from '../utils/httpError.js';

const SAFE = new Set(['GET', 'HEAD', 'OPTIONS']);

// Defence in depth on top of SameSite=Strict cookies:
//  1. state-changing requests must carry a custom header (cross-site forms/images cannot set it,
//     and cross-origin fetch with it triggers a CORS preflight that we never approve)
//  2. if the browser sends an Origin header it must match our own origin
export const csrfGuard = (allowedOrigin) => (req, _res, next) => {
  if (SAFE.has(req.method)) return next();
  if (req.get('x-requested-with') !== 'weathermind')
    return next(new HttpError(403, 'CSRF_BLOCKED', 'Missing required request header.'));
  const origin = req.get('origin');
  if (origin && origin !== allowedOrigin)
    return next(new HttpError(403, 'CSRF_BLOCKED', 'Cross-origin request rejected.'));
  next();
};
