// All SQL lives here. Every query is parameterised (no string concatenation of user input).
export const users = {
  create: (db, email, passwordHash) => {
    const r = db.prepare('INSERT INTO users (email, password_hash) VALUES (?, ?)').run(email, passwordHash);
    return Number(r.lastInsertRowid);
  },
  byEmail: (db, email) => db.prepare('SELECT * FROM users WHERE email = ?').get(email),
  byId: (db, id) => db.prepare('SELECT id, email, created_at FROM users WHERE id = ?').get(id),
};

export const places = {
  list: (db, userId) =>
    db.prepare('SELECT id, name, country, lat, lon, created_at FROM saved_places WHERE user_id = ? ORDER BY created_at DESC').all(userId),
  add: (db, userId, p) => {
    db.prepare('INSERT OR IGNORE INTO saved_places (user_id, name, country, lat, lon) VALUES (?, ?, ?, ?, ?)')
      .run(userId, p.name, p.country ?? null, p.lat, p.lon);
    return db.prepare('SELECT id, name, country, lat, lon, created_at FROM saved_places WHERE user_id = ? AND lat = ? AND lon = ?')
      .get(userId, p.lat, p.lon);
  },
  remove: (db, userId, id) =>
    db.prepare('DELETE FROM saved_places WHERE id = ? AND user_id = ?').run(id, userId).changes > 0,
};

export const history = {
  add: (db, userId, r) =>
    db.prepare(`INSERT INTO prediction_history
      (user_id, place_name, country, lat, lon, target_date, mode, condition, temp_max, temp_min)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .run(userId, r.place.name, r.place.country ?? null, r.place.lat, r.place.lon, r.date, r.mode,
           r.summary.condition, r.summary.tempMax, r.summary.tempMin),
  list: (db, userId, limit = 50) =>
    db.prepare(`SELECT id, place_name AS name, country, lat, lon, target_date AS date, mode, condition,
                temp_max AS tempMax, temp_min AS tempMin, created_at
                FROM prediction_history WHERE user_id = ? ORDER BY id DESC LIMIT ?`).all(userId, limit),
  remove: (db, userId, id) =>
    db.prepare('DELETE FROM prediction_history WHERE id = ? AND user_id = ?').run(id, userId).changes > 0,
};

export const cache = {
  get: (db, key, nowMs = Date.now()) => {
    const row = db.prepare('SELECT value FROM cache WHERE key = ? AND expires_at > ?').get(key, nowMs);
    return row ? JSON.parse(row.value) : null;
  },
  set: (db, key, value, ttlSeconds, nowMs = Date.now()) => {
    db.prepare('INSERT OR REPLACE INTO cache (key, value, expires_at) VALUES (?, ?, ?)')
      .run(key, JSON.stringify(value), nowMs + ttlSeconds * 1000);
  },
  purgeExpired: (db, nowMs = Date.now()) =>
    db.prepare('DELETE FROM cache WHERE expires_at <= ?').run(nowMs).changes,
};
