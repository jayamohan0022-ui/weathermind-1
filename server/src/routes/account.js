import { Router } from 'express';
import { validate } from '../middleware/validate.js';
import { placeBody, idParam } from '../schemas.js';
import { places, history } from '../repo.js';
import { HttpError } from '../utils/httpError.js';

// Every query is scoped by req.user.id, so users can never read or delete each other's rows (no IDOR).
export function accountRoutes({ db, auth }) {
  const r = Router();
  r.use(auth.requireAuth);

  r.get('/places', (req, res) => res.json({ places: places.list(db, req.user.id) }));
  r.post('/places', validate({ body: placeBody }), (req, res) =>
    res.status(201).json({ place: places.add(db, req.user.id, req.valid.body) }));
  r.delete('/places/:id', validate({ params: idParam }), (req, res) => {
    if (!places.remove(db, req.user.id, req.valid.params.id)) throw new HttpError(404, 'NOT_FOUND', 'Place not found.');
    res.status(204).end();
  });

  r.get('/history', (req, res) => res.json({ history: history.list(db, req.user.id) }));
  r.delete('/history/:id', validate({ params: idParam }), (req, res) => {
    if (!history.remove(db, req.user.id, req.valid.params.id)) throw new HttpError(404, 'NOT_FOUND', 'Entry not found.');
    res.status(204).end();
  });

  return r;
}
