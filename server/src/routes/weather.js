import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { validate } from '../middleware/validate.js';
import { geocodeQuery, predictBody } from '../schemas.js';
import { cache, history } from '../repo.js';
import { asyncHandler } from '../utils/httpError.js';

export function weatherRoutes({ db, auth, weather, predictions }) {
  const r = Router();
  // Predictions can trigger paid AI calls and upstream API usage, so they get a tighter limit.
  const predictLimiter = rateLimit({
    windowMs: 60 * 1000, limit: 12, standardHeaders: 'draft-7', legacyHeaders: false,
    message: { error: { code: 'RATE_LIMITED', message: 'Too many predictions. Please wait a minute.' } },
  });

  r.get('/geocode', validate({ query: geocodeQuery }), asyncHandler(async (req, res) => {
    const q = req.valid.query.q;
    const key = `geo:${q.toLowerCase()}`;
    let results = cache.get(db, key);
    if (!results) {
      results = await weather.geocode(q);
      cache.set(db, key, results, 7 * 86400);
    }
    res.json({ results });
  }));

  r.post('/predict', predictLimiter, auth.optionalAuth, validate({ body: predictBody }), asyncHandler(async (req, res) => {
    const result = await predictions.predict(req.valid.body);
    if (req.user) history.add(db, req.user.id, result);
    res.json(result);
  }));

  return r;
}
