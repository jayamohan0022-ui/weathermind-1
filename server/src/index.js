import { config } from './config.js';
import { createLogger } from './logger.js';
import { openDb } from './db.js';
import { cache } from './repo.js';
import { createApp } from './app.js';
import { createWeatherClient } from './services/openmeteo.js';
import { createNarrator } from './services/narrator.js';
import { createPredictionService } from './services/predictionService.js';

const logger = createLogger(config.LOG_LEVEL);
const db = openDb(config.DB_PATH);
const weather = createWeatherClient({ climateModel: config.CLIMATE_MODEL, logger });
const narrate = createNarrator({ apiKey: config.ANTHROPIC_API_KEY, model: config.ANTHROPIC_MODEL, logger });
const predictions = createPredictionService({ db, weather, narrate, climateModel: config.CLIMATE_MODEL });

const app = createApp({ config, db, logger, weather, predictions });
const server = app.listen(config.PORT, () =>
  logger.info({ port: config.PORT, env: config.NODE_ENV, ai: Boolean(config.ANTHROPIC_API_KEY) }, 'WeatherMind API listening'));

const purge = setInterval(() => {
  try { cache.purgeExpired(db); } catch (err) { logger.warn({ err: err.message }, 'cache purge failed'); }
}, 6 * 60 * 60 * 1000);
purge.unref();

function shutdown(signal) {
  logger.info({ signal }, 'Shutting down');
  clearInterval(purge);
  server.close(() => { db.close(); process.exit(0); });
  setTimeout(() => process.exit(1), 10_000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (reason) => logger.error({ reason: String(reason) }, 'Unhandled promise rejection'));
process.on('uncaughtException', (err) => { logger.fatal({ err }, 'Uncaught exception'); process.exit(1); });
