const DEFAULT_BASE = "http://127.0.0.1:8000";

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || DEFAULT_BASE
).replace(/\/$/, "");

export class ApiError extends Error {
  constructor(message, { status, body } = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status ?? 0;
    this.body = body ?? null;
  }
}

/** Normalize to E.164 (+digits only) for backend phone validation. */
export function toE164(phone) {
  const raw = String(phone || "").replace(/[\s()-]/g, "");
  if (!raw) return null;

  const withPlus = raw.startsWith("+")
    ? raw
    : /^\d{8,15}$/.test(raw)
      ? `+${raw}`
      : null;

  if (!withPlus) return null;
  if (!/^\+[1-9]\d{7,14}$/.test(withPlus)) return null;

  return withPlus;
}

function detailMessage(body, fallback) {
  if (body == null) return fallback;
  if (typeof body === "string") return body;

  const detail = body.detail;

  if (typeof detail === "string") return detail;

  if (Array.isArray(detail)) {
    return detail
      .map((item) => {
        const field = Array.isArray(item?.loc)
          ? item.loc
              .filter((part) => part !== "body" && part !== "query")
              .join(".")
          : "";

        const message =
          item?.msg || item?.message || JSON.stringify(item);

        return field ? `${field}: ${message}` : message;
      })
      .join("; ");
  }

  if (typeof body.message === "string") return body.message;

  try {
    return JSON.stringify(body);
  } catch {
    return fallback;
  }
}

function authHeaders() {
  try {
    const raw = localStorage.getItem("monjed_session");
    if (!raw) return {};

    const session = JSON.parse(raw);

    if (session?.access_token) {
      return {
        Authorization: `Bearer ${session.access_token}`,
      };
    }
  } catch {
    /* Ignore an invalid locally stored session. */
  }

  return {};
}

export async function request(
  path,
  { method = "GET", body, headers } = {}
) {
  const url = `${API_BASE_URL}${
    path.startsWith("/") ? path : `/${path}`
  }`;

  let response;

  try {
    response = await fetch(url, {
      method,
      headers: {
        Accept: "application/json",
        ...authHeaders(),
        ...(body !== undefined
          ? { "Content-Type": "application/json" }
          : {}),
        ...headers,
      },
      ...(body !== undefined
        ? { body: JSON.stringify(body) }
        : {}),
    });
  } catch (error) {
    throw new ApiError(
      "Cannot reach the MONJED API. Confirm the backend is running and CORS allows this origin.",
      {
        status: 0,
        body: { cause: error?.message },
      }
    );
  }

  const raw = await response.text();
  let parsed = null;

  if (raw) {
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = raw;
    }
  }

  const isAuthAttempt =
    path.startsWith("/auth/login") ||
    path.startsWith("/auth/admin") ||
    path.startsWith("/auth/register") ||
    path.startsWith("/auth/verify-otp") ||
    path.startsWith("/auth/resend-otp");

  if (response.status === 401 && !isAuthAttempt) {
    localStorage.removeItem("monjed_session");

    window.dispatchEvent(
      new CustomEvent("monjed:unauthorized", {
        detail: {
          path,
          message: detailMessage(
            parsed,
            "Your session has expired. Please sign in again."
          ),
        },
      })
    );
  }

  if (!response.ok) {
    throw new ApiError(
      detailMessage(
        parsed,
        response.statusText || "Request failed"
      ),
      {
        status: response.status,
        body: parsed,
      }
    );
  }

  return parsed;
}

export function get(path) {
  return request(path, { method: "GET" });
}

export function post(path, body) {
  return request(path, { method: "POST", body });
}

export function put(path, body) {
  return request(path, { method: "PUT", body });
}

export function patch(path, body) {
  return request(path, { method: "PATCH", body });
}

export function del(path) {
  return request(path, { method: "DELETE" });
}

export function healthCheck() {
  return get("/health");
}

/** Risk assessment */
export function assessFloodRisk(payload) {
  return post("/risk/flood", payload);
}

export function assessEarthquakeRisk(payload) {
  return post("/risk/earthquake", payload);
}

/** Community reports */
export function analyzeCommunityReport(payload) {
  return post("/api/community-reports/analyze", payload);
}

export function submitCommunityReport(payload) {
  return post("/api/community-reports/submit", payload);
}

export function listCommunityReports(params = {}) {
  const query = new URLSearchParams();

  if (params.zone_id) {
    query.set("zone_id", params.zone_id);
  }

  if (params.verified != null) {
    query.set("verified", String(params.verified));
  }

  if (params.resolved != null) {
    query.set("resolved", String(params.resolved));
  }

  const suffix = query.toString();

  return get(
    `/api/community-reports${suffix ? `?${suffix}` : ""}`
  );
}

export function recentCommunityReports(zoneId) {
  return get(
    `/api/community-reports/recent/${encodeURIComponent(zoneId)}`
  );
}

export function verifyCommunityReport(id) {
  return patch(
    `/api/community-reports/${encodeURIComponent(id)}/verify`
  );
}

export function resolveCommunityReport(id) {
  return patch(
    `/api/community-reports/${encodeURIComponent(id)}/resolve`
  );
}

/** Authentication and contact */
export function submitContact(payload) {
  return post("/auth/contact", payload);
}

export function registerUser(payload) {
  return post("/auth/register", payload);
}

export function loginUser(payload) {
  return post("/auth/login", payload);
}

export function loginAdmin(payload) {
  return post("/auth/admin", payload);
}

export function verifyOtp(payload) {
  return post("/auth/verify-otp", payload);
}

export function resendOtp(payload) {
  return post("/auth/resend-otp", payload);
}

/** Multi-device account session security */
export function listAuthSessions() {
  return get("/auth/sessions");
}

export function revokeAuthSession(sessionId) {
  return post(`/auth/sessions/${encodeURIComponent(sessionId)}/revoke`);
}

export function revokeOtherAuthSessions() {
  return post("/auth/sessions/revoke-others");
}

export function acknowledgeAuthSessionAlert(sessionId) {
  return post(`/auth/sessions/${encodeURIComponent(sessionId)}/acknowledge`);
}

export function logoutAuthSession() {
  return post("/auth/logout");
}

/** Users */
export function listPlatformUsers(params = {}) {
  const query = new URLSearchParams();

  if (params.role) {
    query.set("role", params.role);
  }

  if (params.zone_id) {
    query.set("zone_id", params.zone_id);
  }

  const suffix = query.toString();

  return get(`/users${suffix ? `?${suffix}` : ""}`);
}

export function getUserProfile(userId) {
  return get(
    `/users/${encodeURIComponent(userId)}/profile`
  );
}

export function updateUserProfile(userId, payload) {
  return patch(
    `/users/${encodeURIComponent(userId)}/profile`,
    payload
  );
}

/** Volunteers */
export function registerVolunteer(payload) {
  return post("/assistance/volunteers", payload);
}

export function listVolunteers(params = {}) {
  const query = new URLSearchParams();

  if (params.zone_id) {
    query.set("zone_id", params.zone_id);
  }

  if (params.available != null) {
    query.set("available", String(params.available));
  }

  const suffix = query.toString();

  return get(
    `/assistance/volunteers${suffix ? `?${suffix}` : ""}`
  );
}

export function setVolunteerAvailability(
  volunteerId,
  available
) {
  return patch(
    `/assistance/volunteers/${encodeURIComponent(volunteerId)}`,
    { available: Boolean(available) }
  );
}

export function listVolunteerInbox(volunteerId) {
  return get(
    `/assistance/volunteers/${encodeURIComponent(
      volunteerId
    )}/requests`
  );
}

export function getMyVolunteerProfile() {
  return get("/assistance/volunteers/me");
}

export function listMyVolunteerInbox() {
  return get("/assistance/volunteers/me/requests");
}

/** Assistance requests */
export function createAssistanceRequest(payload) {
  return post("/assistance/requests", payload);
}

/**
 * Public guest flow.
 * The backend creates or finds a guest account using the phone number.
 */
export function createDistressRequest(payload) {
  return post("/assistance/distress", payload);
}

export function listAssistanceRequests(params = {}) {
  const query = new URLSearchParams();

  if (params.status) {
    query.set("status", params.status);
  }

  const suffix = query.toString();

  return get(
    `/assistance/requests${suffix ? `?${suffix}` : ""}`
  );
}

export function listAllAssistanceForOps() {
  return listAssistanceRequests();
}

export function listPendingAssistance() {
  return listAssistanceRequests({ status: "pending" });
}

export function getAssistanceRequest(id) {
  return get(
    `/assistance/requests/${encodeURIComponent(id)}`
  );
}

export function startAssistanceRequest(id) {
  return post(
    `/assistance/requests/${encodeURIComponent(id)}/start`
  );
}

export function resolveAssistanceRequest(id) {
  return post(
    `/assistance/requests/${encodeURIComponent(id)}/resolve`
  );
}

/** Dashboard */
export function dashboardOverview() {
  return get("/dashboard/overview");
}

export function publicTelemetry() {
  return get("/dashboard/public-telemetry");
}

export function exportIncidentsJson(zoneId = null) {
  const query = zoneId ? `?format=json&zone_id=${encodeURIComponent(zoneId)}` : "?format=json";
  return get(`/dashboard/export/incidents${query}`);
}

export function dashboardRisks(params = {}) {
  const query = new URLSearchParams();

  if (params.zone_id) {
    query.set("zone_id", params.zone_id);
  }

  if (params.hazard) {
    query.set("hazard", params.hazard);
  }

  if (params.limit) {
    query.set("limit", String(params.limit));
  }

  const suffix = query.toString();

  return get(
    `/dashboard/risks${suffix ? `?${suffix}` : ""}`
  );
}

export function dashboardZone(zoneId) {
  return get(
    `/dashboard/zones/${encodeURIComponent(zoneId)}`
  );
}

export function dashboardAlerts(params = {}) {
  const query = new URLSearchParams();

  if (params.zone_id) {
    query.set("zone_id", params.zone_id);
  }

  if (params.limit) {
    query.set("limit", String(params.limit));
  }

  const suffix = query.toString();

  return get(
    `/dashboard/alerts${suffix ? `?${suffix}` : ""}`
  );
}

export function dashboardDecisions(params = {}) {
  const query = new URLSearchParams();

  if (params.zone_id) {
    query.set("zone_id", params.zone_id);
  }

  if (params.limit) {
    query.set("limit", String(params.limit));
  }

  const suffix = query.toString();

  return get(
    `/dashboard/decisions${suffix ? `?${suffix}` : ""}`
  );
}

/** Flood pipeline */
export function pipelineFlood(
  payload,
  accessibilityNeeds = []
) {
  const query = new URLSearchParams();

  accessibilityNeeds.forEach((need) => {
    query.append("accessibility_needs", need);
  });

  const suffix = query.toString();

  return post(
    `/pipeline/flood${suffix ? `?${suffix}` : ""}`,
    payload
  );
}

/** Rescue robot digital twin */
export function createRescueMissionRemote(payload) {
  return post("/rescue-robot/missions", payload);
}

export function mirrorRescueTelemetry(payload) {
  return post("/rescue-robot/telemetry", payload);
}

export function getRescueTelemetryLatest() {
  return get("/rescue-robot/telemetry/latest");
}

export function listRescueMissions() {
  return get("/rescue-robot/missions");
}

/** LoRa / IoT Cybersecurity Gateway */
export function getLoRaSecurityOverview() {
  return get("/lora/security-overview");
}

export function listLoRaDevices() {
  return get("/lora/devices");
}

export function registerLoRaDevice(payload) {
  return post("/lora/devices", payload);
}

export function setLoRaDeviceStatus(deviceId, status, reason) {
  return patch(`/lora/devices/${encodeURIComponent(deviceId)}/status`, {
    status,
    reason,
  });
}

export function rotateLoRaDeviceSecret(deviceId) {
  return post(`/lora/devices/${encodeURIComponent(deviceId)}/rotate-secret`);
}

export function listLoRaSecurityEvents(limit = 30) {
  return get(`/lora/security-events?limit=${encodeURIComponent(limit)}`);
}

export function simulateLoRaAttack(payload) {
  return post("/lora/simulate-attack", payload);
}

/** MONJED AI Intelligence Center */
export function getAiStatus() {
  return get("/ai/status");
}

export function aiAnalyzeReport(payload) {
  return post("/ai/analyze-report", payload);
}

export function aiComposeAlert(payload) {
  return post("/ai/compose-alert", payload);
}

export function aiFormatAlert(payload) {
  return post("/ai/format-alert", payload);
}

export const api = {
  get,
  post,
  patch,
  healthCheck,

  assessFloodRisk,
  assessEarthquakeRisk,

  analyzeCommunityReport,
  submitCommunityReport,
  listCommunityReports,
  recentCommunityReports,
  verifyCommunityReport,
  resolveCommunityReport,

  submitContact,
  registerUser,
  loginUser,
  loginAdmin,
  verifyOtp,
  resendOtp,

  listPlatformUsers,
  getUserProfile,
  updateUserProfile,

  registerVolunteer,
  listVolunteers,
  setVolunteerAvailability,
  listVolunteerInbox,
  getMyVolunteerProfile,
  listMyVolunteerInbox,

  createAssistanceRequest,
  createDistressRequest,
  listAssistanceRequests,
  listAllAssistanceForOps,
  listPendingAssistance,
  getAssistanceRequest,
  startAssistanceRequest,
  resolveAssistanceRequest,

  dashboardOverview,
  publicTelemetry,
  exportIncidentsJson,
  dashboardRisks,
  dashboardZone,
  dashboardAlerts,
  dashboardDecisions,

  pipelineFlood,

  createRescueMissionRemote,
  mirrorRescueTelemetry,
  getRescueTelemetryLatest,
  listRescueMissions,

  getLoRaSecurityOverview,
  listLoRaDevices,
  registerLoRaDevice,
  setLoRaDeviceStatus,
  rotateLoRaDeviceSecret,
  listLoRaSecurityEvents,
  simulateLoRaAttack,

  getAiStatus,
  aiAnalyzeReport,
  aiComposeAlert,
  aiFormatAlert,
};

export default api;