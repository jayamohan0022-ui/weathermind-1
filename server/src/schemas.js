import { z } from 'zod';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').refine((s) => {
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}, 'Not a real calendar date');

// Letters (any language), digits, spaces and basic punctuation only: keeps stored names harmless
// and prevents prompt-injection payloads reaching the AI narrator.
const safeName = z.string().trim().min(1).max(100).regex(/^[\p{L}\p{N}\s.,'’()\-/]+$/u, 'Contains unsupported characters');

export const registerBody = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(10, 'Use at least 10 characters').max(128)
    .refine((p) => /[a-zA-Z]/.test(p) && /\d/.test(p), 'Include at least one letter and one number'),
}).strict();

export const loginBody = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(1).max(128),
}).strict();

export const geocodeQuery = z.object({ q: z.string().trim().min(2).max(80) });

export const predictBody = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  name: safeName.optional(),
  country: safeName.nullish(),
  date: isoDate,
}).strict();

export const placeBody = z.object({
  name: safeName,
  country: safeName.nullish(),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
}).strict();

export const idParam = z.object({ id: z.coerce.number().int().positive() });
