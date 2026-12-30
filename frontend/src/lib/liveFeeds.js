import { API_BASE_URL } from "./api.js";

let inflight = null;
let cachedData = null;
let cachedAt = 0;
const CLIENT_CACHE_MS = 60_000; // 1 minute client-side cache for moment-by-moment live data

/**
 * Fetch real-time Open-Meteo rainfall + USGS earthquake telemetry scored by
 * MONJED's deterministic backend engines (`GET /dashboard/live-feeds`).
 * Deduplicates concurrent callers across Globe, TelemetryTicker, and Map.
 */
export async function fetchLiveFeeds({ force = false } = {}) {
  const now = Date.now();
  if (!force && cachedData && now - cachedAt < CLIENT_CACHE_MS) {
    return cachedData;
  }
  if (!force && inflight) {
    return inflight;
  }

  const url = `${API_BASE_URL}/dashboard/live-feeds${force ? "?refresh=true" : ""}`;
  inflight = fetch(url)
    .then((res) => {
      if (!res.ok) throw new Error(`Live feeds HTTP ${res.status}`);
      return res.json();
    })
    .then((data) => {
      if (Array.isArray(data?.zones) && data.zones.length > 0) {
        cachedData = data;
        cachedAt = Date.now();
      }
      return data;
    })
    .finally(() => {
      inflight = null;
    });

  return inflight;
}
