export class ApiError extends Error {
  constructor(status, code, message, details, requestId) {
    super(message);
    this.status = status; this.code = code; this.details = details; this.requestId = requestId;
  }
}

async function request(path, { method = 'GET', body, signal } = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method, signal, credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'weathermind' },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    if (e.name === 'AbortError') throw e;
    throw new ApiError(0, 'NETWORK', 'Cannot reach the server. Check your connection and try again.');
  }
  if (res.status === 204) return null;
  let data = null;
  try { data = await res.json(); } catch { /* non-JSON body */ }
  if (!res.ok) {
    const e = data?.error;
    throw new ApiError(res.status, e?.code ?? 'ERROR', e?.message ?? `Request failed (${res.status})`, e?.details, e?.requestId);
  }
  return data;
}

export const api = {
  me: () => request('/auth/me'),
  register: (email, password) => request('/auth/register', { method: 'POST', body: { email, password } }),
  login: (email, password) => request('/auth/login', { method: 'POST', body: { email, password } }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  geocode: (q, signal) => request(`/geocode?q=${encodeURIComponent(q)}`, { signal }),
  predict: (payload) => request('/predict', { method: 'POST', body: payload }),
  places: () => request('/account/places'),
  savePlace: (p) => request('/account/places', { method: 'POST', body: p }),
  deletePlace: (id) => request(`/account/places/${id}`, { method: 'DELETE' }),
  history: () => request('/account/history'),
  deleteHistory: (id) => request(`/account/history/${id}`, { method: 'DELETE' }),
};
