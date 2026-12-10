const store = new Map();
const inflight = new Map();

export function getCached(key) {
  const entry = store.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    store.delete(key);
    return null;
  }
  return entry.value;
}

export function setCached(key, value, ttlMs) {
  store.set(key, {
    value,
    expiresAt: Date.now() + ttlMs,
  });
}

export async function wrap(key, ttlMs, fn) {
  const hit = getCached(key);
  if (hit !== null) {
    return { value: hit, cached: true };
  }

  if (inflight.has(key)) {
    const value = await inflight.get(key);
    return { value, cached: true };
  }

  const promise = (async () => {
    try {
      const value = await fn();
      setCached(key, value, ttlMs);
      return value;
    } finally {
      inflight.delete(key);
    }
  })();

  inflight.set(key, promise);
  const value = await promise;
  return { value, cached: false };
}
