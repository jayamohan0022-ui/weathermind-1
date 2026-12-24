import { ZodError } from 'zod';
import { HttpError } from '../utils/httpError.js';

export const notFound = (_req, _res, next) => next(new HttpError(404, 'NOT_FOUND', 'Resource not found.'));

// Single place where every error becomes a consistent JSON body:
//   { error: { code, message, details?, requestId } }
// Internal details/stack traces are logged, never sent to the client.
export const errorHandler = (isProd) => (err, req, res, _next) => {
  let status = 500, code = 'INTERNAL_ERROR', message = 'Something went wrong on our side.', details;

  if (err instanceof ZodError) {
    status = 400; code = 'VALIDATION_ERROR'; message = 'Some fields are invalid.';
    details = err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
  } else if (err instanceof HttpError) {
    ({ status, code, message, details } = err);
  } else if (err.type === 'entity.parse.failed') {
    status = 400; code = 'BAD_JSON'; message = 'Request body is not valid JSON.';
  } else if (err.type === 'entity.too.large') {
    status = 413; code = 'PAYLOAD_TOO_LARGE'; message = 'Request body is too large.';
  }

  if (status >= 500) req.log?.error({ err }, 'Unhandled error');
  else req.log?.debug({ code, status }, 'Request rejected');

  const body = { error: { code, message, requestId: req.id } };
  if (details) body.error.details = details;
  if (!isProd && status === 500) body.error.debug = err.message;
  res.status(status).json(body);
};
