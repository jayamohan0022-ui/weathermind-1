import { z } from 'zod';

try { process.loadEnvFile(new URL('../.env', import.meta.url)); } catch { /* no .env file: rely on real environment */ }

const emptyToUndefined = (v) => (v === '' ? undefined : v);

const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  // Vercel containers receive traffic on port 80 unless PORT is set in the project.
  PORT: z.coerce.number().int().min(1).max(65535).default(process.env.VERCEL ? 80 : 3001),
  JWT_SECRET: z.string({ required_error: 'JWT_SECRET is required' }).min(32, 'JWT_SECRET must be at least 32 characters'),
  // Only /tmp is writable on Vercel, and it is wiped whenever the instance is recycled.
  DB_PATH: z.string().default(process.env.VERCEL ? '/tmp/weathermind.db' : './data/weathermind.db'),
  CLIENT_ORIGIN: z.string().url().default('http://localhost:5173'),
  ANTHROPIC_API_KEY: z.preprocess(emptyToUndefined, z.string().optional()),
  ANTHROPIC_MODEL: z.string().default('claude-sonnet-5-6'),
  CLIMATE_MODEL: z.string().default('EC_Earth3P_HR'),
  // Vercel always fronts the app with one proxy hop; elsewhere assume direct traffic.
  TRUST_PROXY: z.coerce.number().int().min(0).default(process.env.VERCEL ? 1 : 0),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent']).default('info'),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid configuration:');
  for (const i of parsed.error.issues) console.error(`  - ${i.path.join('.')}: ${i.message}`);
  console.error('Copy server/.env.example to server/.env and fill in the values.');
  process.exit(1);
}

export const config = { ...parsed.data, isProd: parsed.data.NODE_ENV === 'production' };
