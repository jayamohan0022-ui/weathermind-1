# WeatherMind

Full-stack weather app: look up any place and any date from **1950 to 2050**.

| Date | What you get | Source |
|---|---|---|
| more than 10 days ago | Historical record | Open-Meteo ERA5 reanalysis |
| −10 … +15 days | Forecast | Open-Meteo numerical weather models |
| more than 15 days ahead | **Climate outlook**: typical conditions for that time of year, compared with a 2001–2020 baseline | Open-Meteo CMIP6 climate models |
| any | Plain-language summary | Claude (optional); built-in template otherwise |

> **Honesty note:** nobody can forecast a specific day months or years ahead. Beyond ~15 days the app
> reports a *climate-model outlook* (expected range, rain likelihood, change versus the recent past)
> and labels it as such. The AI only *explains numbers computed by the server*; it does not invent them.

## Stack
- **Frontend:** React 18 + Vite, React Router, Recharts, accessible combobox/forms, responsive
- **Backend:** Node 22 + Express 4, Zod validation, pino logging
- **Database:** SQLite via Node's built-in `node:sqlite` (users, saved places, history, API cache)
- **Auth:** scrypt password hashes, JWT in an `httpOnly` + `SameSite=Strict` cookie

## Run it
Requires **Node ≥ 22.13**.
```bash
npm install
cp server/.env.example server/.env      # then set JWT_SECRET (see the comment in the file)
npm run dev                             # API :3001, web :5173  ->  open http://localhost:5173
npm test                                # backend unit tests
```
Production: `npm run build && NODE_ENV=production npm start` (Express serves the built client, one origin),
or `docker build -t weathermind . && docker run -p 3001:3001 --env-file server/.env -e NODE_ENV=production -v wm-data:/app/server/data weathermind`.
Run behind HTTPS (the session cookie is `Secure` in production) and set `TRUST_PROXY=1` behind one proxy.

## API
| Method & path | Auth | Purpose |
|---|---|---|
| `GET /api/health` | – | Liveness + DB check |
| `POST /api/auth/register` · `login` · `logout`, `GET /api/auth/me` | – / cookie | Accounts |
| `GET /api/geocode?q=` | – | Place search (cached 7 days) |
| `POST /api/predict` `{lat,lon,name?,country?,date}` | optional | Prediction; saved to history if signed in |
| `GET/POST/DELETE /api/account/places` | required | Saved places |
| `GET/DELETE /api/account/history` | required | Prediction history |

Errors always look like `{ "error": { "code", "message", "details?", "requestId" } }`.

## Security measures
- Passwords: scrypt with per-user salt, constant-time compare, dummy hash for unknown emails (no timing leak), generic login error
- Sessions: `httpOnly`, `SameSite=Strict`, `Secure` in prod, HS256 pinned on verify, 7-day expiry
- CSRF: SameSite + mandatory `X-Requested-With` header + `Origin` check on all state-changing requests
- Input: Zod schemas on every body/query/param (`.strict()`, length and range limits, character allow-list for names); 10 KB body limit
- SQL: parameterised statements only; every account query is scoped by `user_id` (no IDOR); foreign keys with cascade
- Rate limits: global 120/min, auth 15 per 15 min, predictions 12/min
- Headers: Helmet with strict CSP (`script-src 'self'`), no framing, no-referrer, `no-store` on API responses
- Secrets: required `JWT_SECRET` (≥32 chars) validated at boot; API key stays server-side; logs redact cookies/passwords
- Errors: centralised handler, no stack traces in production, request IDs for support/debugging
- Resilience: upstream timeouts, graceful fallback if AI is down, graceful shutdown, cache purge job

## Debugging
- Every response carries `X-Request-Id`; the same id is in server logs and shown in UI error messages
- `LOG_LEVEL=debug` shows rejected requests; dev mode includes `error.debug` on 500s
- `GET /api/health` reports DB status and whether AI narration is enabled
- React `ErrorBoundary` prevents white screens

## Known limits / next steps
- No email verification or password reset yet; no refresh-token rotation or account deletion endpoint
- SQLite suits one server; move to Postgres for horizontal scaling
- Open-Meteo's free tier is for non-commercial use; get a commercial plan before monetising
- Add Playwright end-to-end tests and ESLint/Prettier in CI
