import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  applyProfileToSession,
  clearSession,
  getSession,
  setSession,
  toClientSession,
} from "./storage.js";
import {
  loginAdmin as apiLoginAdmin,
  loginUser as apiLoginUser,
  registerUser as apiRegisterUser,
  verifyOtp as apiVerifyOtp,
  resendOtp as apiResendOtp,
  logoutAuthSession as apiLogoutSession,
  getMyVolunteerProfile as apiGetMyVolunteerProfile,
  setVolunteerAvailability as apiSetAvailability,
  getUserProfile as apiGetUserProfile,
  updateUserProfile as apiUpdateUserProfile,
  toE164,
} from "./api.js";

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [session, setSessionState] = useState(() => getSession());

  useEffect(() => {
  function handleUnauthorized() {
    clearSession();
    setSessionState(null);
  }

  window.addEventListener(
    "monjed:unauthorized",
    handleUnauthorized
  );

  return () => {
    window.removeEventListener(
      "monjed:unauthorized",
      handleUnauthorized
    );
  };
}, []);

  const value = useMemo(() => {
    function persist(next) {
      setSession(next);
      setSessionState(next);
    }

    async function finishVolunteerLogin(auth) {
      if (auth?.user?.role !== "volunteer" || !auth?.access_token) {
        throw new Error("This account is not a verified volunteer account.");
      }

      // api.js reads the bearer token from the persisted session.
      // Save a provisional session before requesting the backend-owned profile.
      const provisional = toClientSession(auth);
      persist(provisional);

      try {
        const volunteer = await apiGetMyVolunteerProfile();
        if (!volunteer?.volunteer_id) {
          throw new Error("Volunteer profile is missing its volunteer ID.");
        }
        const next = toClientSession(auth, {
          volunteer_id: volunteer.volunteer_id,
          available: volunteer.available,
          vehicleType: volunteer.vehicle_type,
          capacity: volunteer.capacity,
          skills: volunteer.skills,
        });
        persist(next);
        return next;
      } catch (error) {
        // A verified account without a linked profile must not open the dashboard.
        clearSession();
        setSessionState(null);
        throw error;
      }
    }

    return {
      session,
      isSignedIn: !!session,
      isUser: session?.role === "user" || session?.role === "citizen",
      isAdmin: session?.role === "admin",
      isVolunteer: session?.role === "volunteer",

      setSession(sessionData, extras = {}) {
        if (sessionData?.role && sessionData?.id && !sessionData?.user) {
          const next = { ...sessionData, ...extras };
          persist(next);
          return next;
        }
        const next = toClientSession(sessionData, extras);
        persist(next);
        return next;
      },

      async loginAsUser(identifier, password) {
        const res = await apiLoginUser({
          identifier: String(identifier || "").trim(),
          password,
        });
        if (res?.requires_otp) {
          return res;
        }
        if (res?.user?.role === "volunteer") {
          return finishVolunteerLogin(res);
        }
        const next = toClientSession(res);
        persist(next);
        return next;
      },

      async signupUser(profile) {
        const display_name = String(profile.name || "").trim();
        const email = String(profile.email || "").trim().toLowerCase();
        const password = String(profile.password || "");
        if (display_name.length < 2) {
          throw new Error("Full name is required (at least 2 characters).");
        }
        if (!email.includes("@")) {
          throw new Error("A valid email is required.");
        }
        if (password.length < 8) {
          throw new Error("Password must be at least 8 characters.");
        }

        const phoneRaw = String(profile.phone || "").trim();
        const phone = phoneRaw ? toE164(phoneRaw) : null;
        if (phoneRaw && !phone) {
          throw new Error(
            "Phone must be international format, e.g. +254712345678 (or leave it blank)."
          );
        }

        const payload = {
          display_name,
          email,
          password,
          role: "citizen",
          preferred_language: profile.preferred_language || "en",
          accessibility_needs: profile.accessibility_needs || [],
          notification_consent: profile.notification_consent !== false,
        };
        if (phone) payload.phone = phone;
        if (profile.countryCode || profile.zone_id) {
          payload.zone_id = profile.countryCode || profile.zone_id;
        }
        if (profile.country) payload.country = profile.country;

        const res = await apiRegisterUser(payload);
        if (res?.requires_otp) {
          return {
            ...res,
            _extras: {
              zone: profile.zone || "",
              countryCode: profile.countryCode || "",
            },
          };
        }

        const next = toClientSession(res, {
          zone: profile.zone || "",
          countryCode: profile.countryCode || "",
        });
        persist(next);
        return next;
      },

      async loginAsVolunteer(identifier, password) {
        const res = await apiLoginUser({
          identifier: String(identifier || "").trim(),
          password,
        });
        if (res?.requires_otp) {
          return res;
        }
        return finishVolunteerLogin(res);
      },

      async signupVolunteer(profile) {
        const phoneRaw = String(profile.phone || "").trim();
        const phone = toE164(phoneRaw);
        if (phoneRaw && !phone) {
          throw new Error("Phone must include a valid country code.");
        }
        const zoneId = String(profile.zone_id || "").trim().toUpperCase();
        if (!zoneId) throw new Error("Select a valid country / zone.");

        const res = await apiRegisterUser({
          display_name: String(profile.name || "").trim(),
          email: String(profile.email || "").trim().toLowerCase(),
          password: profile.password,
          ...(phone ? { phone } : {}),
          role: "volunteer",
          zone_id: zoneId,
          country: profile.country,
          skills: profile.skills || [],
          vehicle_type: profile.vehicleType === "none" ? null : profile.vehicleType || null,
          capacity: profile.vehicleType === "none" ? 1 : profile.capacity,
          preferred_language: "en",
          notification_consent: true,
        });

        if (res?.requires_otp) {
          return res;
        }
        if (res?.access_token && res?.user?.role === "volunteer") {
          return finishVolunteerLogin(res);
        }
        throw new Error("Unexpected volunteer registration response.");
      },

      finishVolunteerLogin,

      async loginAsAdmin(identifier, password) {
        const res = await apiLoginAdmin({
          identifier: String(identifier || "").trim(),
          password,
        });
        if (res?.requires_otp) {
          return res;
        }
        if (res?.user?.role && res.user.role !== "admin") {
          throw new Error("This account is not an admin account.");
        }
        const next = toClientSession(res);
        persist(next);
        return next;
      },

      async verifyOtpCode(otpToken, code, { expectedRole = null, extras = {} } = {}) {
        const auth = await apiVerifyOtp({
          otp_token: otpToken,
          code: String(code || "").trim(),
        });
        const actualRole = auth?.user?.role;
        if (expectedRole === "admin" && actualRole !== "admin") {
          throw new Error("This account is not an admin account.");
        }
        if (expectedRole === "volunteer" && actualRole !== "volunteer") {
          throw new Error("This account is not a verified volunteer account.");
        }
        if (actualRole === "volunteer") {
          return finishVolunteerLogin(auth);
        }
        const next = toClientSession(auth, extras);
        persist(next);
        return next;
      },

      async resendOtpCode(otpToken) {
        return apiResendOtp({ otp_token: otpToken });
      },

      async refreshProfile() {
        if (!session?.id) return null;
        const profile = await apiGetUserProfile(session.id);
        const next = applyProfileToSession(session, profile);
        persist(next);
        return next;
      },

      async updateProfile(patch) {
        if (!session?.id) return null;
        const body = {};
        const setTrimmed = (key, val) => {
          if (typeof val === "string" && val.trim()) body[key] = val.trim();
        };
        setTrimmed("display_name", patch.name);
        setTrimmed("role_title", patch.title);
        setTrimmed("organization", patch.organization);
        setTrimmed("work_email", patch.email);
        if (typeof patch.phone === "string" && patch.phone.trim()) {
          const e164 = toE164(patch.phone);
          if (!e164) {
            throw new Error("Phone must be international format, e.g. +254712345678.");
          }
          body.phone = e164;
        }
        setTrimmed("zone_id", patch.zone_id);
        setTrimmed("country", patch.country);
        if (patch.preferred_language != null) {
          body.preferred_language = patch.preferred_language;
        }
        if (patch.notification_consent != null) {
          body.notification_consent = patch.notification_consent;
        }
        if (patch.accessibility_needs != null) {
          body.accessibility_needs = patch.accessibility_needs;
        }

        const profile = await apiUpdateUserProfile(session.id, body);
        const localExtras = {};
        if (patch.avatar != null) localExtras.avatar = patch.avatar;
        if (patch.zone != null) localExtras.zone = patch.zone;
        if (patch.vehicleType != null) localExtras.vehicleType = patch.vehicleType;
        if (patch.capacity != null) localExtras.capacity = patch.capacity;

        const next = {
          ...applyProfileToSession(session, profile),
          ...localExtras,
        };
        persist(next);
        return next;
      },

      async updateAdminProfile(profile) {
        if (!session?.id) return null;
        const body = {};
        const setTrimmed = (key, val) => {
          if (typeof val === "string" && val.trim()) body[key] = val.trim();
        };
        setTrimmed("display_name", profile.name);
        setTrimmed("role_title", profile.title);
        setTrimmed("organization", profile.organization);
        setTrimmed("work_email", profile.email);
        if (typeof profile.phone === "string" && profile.phone.trim()) {
          const e164 = toE164(profile.phone);
          if (!e164) {
            throw new Error("Phone must be international format, e.g. +254712345678.");
          }
          body.phone = e164;
        }
        setTrimmed("country", profile.country);
        setTrimmed("zone_id", profile.zone_id || session.zone_id);

        const apiProfile = await apiUpdateUserProfile(session.id, body);
        const next = applyProfileToSession(session, apiProfile);
        if (profile.zone != null) next.zone = profile.zone;
        persist(next);
        return next;
      },

      logout() {
        if (session?.accessToken) {
          apiLogoutSession().catch(() => {});
        }
        clearSession();
        setSessionState(null);
      },

      async setAvailability(available) {
        if (session?.role !== "volunteer") return;
        const volunteerId = session.volunteer_id;
        if (!volunteerId) {
          throw new Error("Volunteer profile is not linked to this session.");
        }
        const updated = await apiSetAvailability(volunteerId, available);
        const next = {
          ...session,
          available: updated.available,
          volunteer_id: updated.volunteer_id || volunteerId,
        };
        persist(next);
      },
    };
  }, [session]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
