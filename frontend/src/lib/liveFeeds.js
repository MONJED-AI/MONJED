import { API_BASE_URL } from "./api.js";

let inflight = null;
let inflightForce = null;
let cachedData = null;
let cachedAt = 0;
const CLIENT_CACHE_MS = 20_000; // 20s client cache for moment-by-moment live updates
const listeners = new Set();

function notifyListeners(data) {
  for (const listener of listeners) {
    try {
      listener(data);
    } catch {
      // ignore subscriber errors
    }
  }
}

/**
 * Subscribe to live feed updates so all mounted components (Map, Africa Monitor,
 * TelemetryTicker) stay synchronized whenever a fresh payload arrives.
 */
export function subscribeLiveFeeds(listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/**
 * Fetch real-time Open-Meteo rainfall + USGS earthquake telemetry scored by
 * MONJED's deterministic backend engines (`GET /dashboard/live-feeds`).
 * Deduplicates concurrent callers across Africa Monitor, TelemetryTicker, and Map.
 */
export async function fetchLiveFeeds({ force = false } = {}) {
  const now = Date.now();
  if (!force && cachedData && now - cachedAt < CLIENT_CACHE_MS) {
    return cachedData;
  }
  if (!force && inflight) {
    return inflight;
  }
  if (force && inflightForce) {
    return inflightForce;
  }

  const url = `${API_BASE_URL}/dashboard/live-feeds${force ? "?refresh=true" : ""}`;
  const req = fetch(url, { cache: force ? "no-store" : "default" })
    .then((res) => {
      if (!res.ok) throw new Error(`Live feeds HTTP ${res.status}`);
      return res.json();
    })
    .then((data) => {
      if (Array.isArray(data?.zones) && data.zones.length > 0) {
        cachedData = data;
        cachedAt = Date.now();
        notifyListeners(data);
      }
      return data;
    })
    .finally(() => {
      if (force) {
        inflightForce = null;
      } else {
        inflight = null;
      }
    });

  if (force) {
    inflightForce = req;
  } else {
    inflight = req;
  }
  return req;
}
