import { useState, useEffect, useRef } from "react";
import { useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Phone, Mail, ShieldCheck } from "lucide-react";
import { useAuth } from "../lib/auth.jsx";
import { ApiError } from "../lib/api.js";
import { useNavLoad } from "../components/PageLoader.jsx";
import TextField from "../components/ui/TextField.jsx";
import PasswordField from "../components/ui/PasswordField.jsx";
import OtpVerificationCard from "../components/auth/OtpVerificationCard.jsx";
import { ZONES } from "../data/zones.js";
import { EASE_COMMAND } from "../lib/motion.js";

const SKILL_OPTIONS = Object.freeze([
  { value: "medical_support", label: "First aid" },
  { value: "transportation", label: "Driving / Transportation" },
  { value: "rescue_support", label: "Boat / water rescue" },
  { value: "general_support", label: "Logistics / Shelter setup" },
  { value: "mobility_assistance", label: "Mobility assistance" },
]);

const VALID_SKILL_VALUES = new Set(SKILL_OPTIONS.map(({ value }) => value));

function getErrorMessage(error, fallback) {
  if (error instanceof ApiError && error.message) return error.message;
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

const VEHICLES = [
  { value: "none", label: "No vehicle" },
  { value: "motorcycle", label: "Motorcycle" },
  { value: "car", label: "Car" },
  { value: "van", label: "Van / pickup" },
  { value: "boat", label: "Boat" },
];

export default function VolunteerAuthPage() {
  const {
    isVolunteer,
    isAdmin,
    signupVolunteer,
    loginAsVolunteer,
    loginAsAdmin,
    verifyOtpCode,
    resendOtpCode,
  } = useAuth();
  const { go } = useNavLoad();
  const location = useLocation();
  const redirected = useRef(false);

  const [mode, setMode] = useState(
    location.state?.mode === "staff" ? "staff" : "login"
  );

  useEffect(() => {
    if (location.state?.mode === "staff") {
      const timer = setTimeout(() => setMode("staff"), 0);
      return () => clearTimeout(timer);
    }
  }, [location.state?.mode]);

  const [error, setError] = useState("");
  const [skills, setSkills] = useState([]);
  const [vehicle, setVehicle] = useState("none");
  const [passengerCapacity, setPassengerCapacity] = useState("3");
  const [zoneId, setZoneId] = useState("KE");
  const [busy, setBusy] = useState(false);
  const [otpChallenge, setOtpChallenge] = useState(null);
  const [otpExpectedRole, setOtpExpectedRole] = useState("volunteer");
  const [otpVerified, setOtpVerified] = useState(false);

  useEffect(() => {
    if (redirected.current) return;
    if (isVolunteer) {
      redirected.current = true;
      go("/volunteer/dashboard", { replace: true, label: "Opening dashboard…" });
    } else if (isAdmin) {
      redirected.current = true;
      go("/admin", { replace: true, label: "Opening operations…" });
    }
  }, [isVolunteer, isAdmin, go]);

  async function onLogin(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const data = new FormData(e.target);
    const identifier = String(data.get("identifier") || "").trim();
    const password = String(data.get("password") || "");
    try {
      if (mode === "staff") {
        const res = await loginAsAdmin(identifier, password);
        if (res?.requires_otp) {
          setOtpExpectedRole("admin");
          setOtpChallenge(res);
          setOtpVerified(false);
          return;
        }
        redirected.current = true;
        go("/admin", { label: "Opening operations…" });
        return;
      }
      const res = await loginAsVolunteer(identifier, password);
      if (res?.requires_otp) {
        setOtpExpectedRole("volunteer");
        setOtpChallenge(res);
        setOtpVerified(false);
        return;
      }
      redirected.current = true;
      go(location.state?.from || "/volunteer/dashboard", {
        label: "Opening dashboard…",
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : err.message || "Login failed");
    } finally {
      setBusy(false);
    }
  }

  async function onSignup(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const data = new FormData(e.target);
    const zone = ZONES.find((z) => z.code === zoneId);
    const emailVal = String(data.get("email") || "").trim();
    const selectedSkills = skills.filter((skill) =>
      VALID_SKILL_VALUES.has(skill)
    );

    try {
      if (!zone) {
        throw new Error("Please select a valid country / zone.");
      }
      if (selectedSkills.length === 0) {
        throw new Error("Please select at least one skill.");
      }

      const capacity = vehicle === "none" ? 1 : Number(data.get("capacity"));
      if (
        vehicle !== "none" &&
        (!Number.isInteger(capacity) || capacity < 1 || capacity > 100)
      ) {
        throw new Error("Enter a vehicle passenger capacity between 1 and 100.");
      }

      const res = await signupVolunteer({
        name: String(data.get("name") || "").trim(),
        email: emailVal,
        phone: String(data.get("phone") || "").trim(),
        password: String(data.get("password") || ""),
        country: zone?.name || zoneId,
        zone_id: zoneId,
        vehicleType: vehicle,
        capacity,
        skills: selectedSkills,
      });

      if (res?.requires_otp) {
        setOtpExpectedRole("volunteer");
        setOtpChallenge(res);
        setOtpVerified(false);
        return;
      }

      redirected.current = true;
      go("/volunteer/dashboard", { label: "Opening dashboard…" });
    } catch (err) {
      setError(getErrorMessage(err, "Signup failed"));
    } finally {
      setBusy(false);
    }
  }

  const navTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (navTimerRef.current) clearTimeout(navTimerRef.current);
    };
  }, []);

  async function onVerifyOtp(code) {
    if (!otpChallenge?.otp_token) return;
    setError("");
    setBusy(true);
    redirected.current = true;
    try {
      await verifyOtpCode(otpChallenge.otp_token, code, {
        expectedRole: otpExpectedRole,
      });
      setOtpVerified(true);
      const dest =
        otpExpectedRole === "admin"
          ? "/admin"
          : location.state?.from || "/volunteer/dashboard";
      navTimerRef.current = setTimeout(() => {
        go(dest, {
          label:
            dest === "/admin" ? "Opening operations…" : "Opening dashboard…",
        });
      }, 380);
    } catch (err) {
      redirected.current = false;
      setError(getErrorMessage(err, "Verification failed"));
    } finally {
      setBusy(false);
    }
  }

  async function onResendOtp() {
    if (!otpChallenge?.otp_token) return 60;
    setError("");
    try {
      const fresh = await resendOtpCode(otpChallenge.otp_token);
      setOtpChallenge(fresh);
      return fresh?.resend_after_seconds || 60;
    } catch (err) {
      setError(getErrorMessage(err, "Could not resend verification code."));
      throw err;
    }
  }

  return (
    <div className="mx-auto max-w-md px-5 sm:px-8 py-12">
      <AnimatePresence mode="wait">
        {otpChallenge ? (
          <OtpVerificationCard
            key="vol-otp"
            email={otpChallenge.email}
            message={otpChallenge.message}
            emailProvider={otpChallenge.email_provider}
            resendAfterSeconds={otpChallenge.resend_after_seconds || 60}
            busy={busy}
            verified={otpVerified}
            error={error}
            onVerify={onVerifyOtp}
            onResend={onResendOtp}
            onBack={() => {
              setOtpChallenge(null);
              setError("");
            }}
          />
        ) : (
          <motion.div
            key={mode}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.24, ease: EASE_COMMAND }}
            className="rounded-2xl border border-line bg-panel/75 backdrop-blur-sm p-6 sm:p-8 shadow-xl shadow-black/10"
          >
            <p className="text-[13px] font-medium text-amber inline-flex items-center gap-1.5">
              <ShieldCheck size={14} />
              {mode === "staff" ? "Operations access · Email OTP" : "Volunteer access · Email OTP"}
            </p>

            <h1 className="mt-3 font-display text-3xl font-bold">
              {mode === "signup"
                ? "Become a volunteer"
                : mode === "staff"
                  ? "Staff log in"
                  : "Log in"}
            </h1>

            <p className="mt-3 text-sm text-slate leading-relaxed">
              {mode === "signup"
                ? "Create a verified volunteer account on MONJED. Matching happens on your private dashboard."
                : mode === "staff"
                  ? "Sign in with an admin account email and password. A 6-digit email OTP will confirm access."
                  : "Log in with the email or phone you registered as a volunteer."}
            </p>

            {error && (
              <p className="mt-4 text-sm text-crimson border border-crimson/30 bg-crimson/10 rounded-md px-3 py-2">
                {error}
              </p>
            )}

            {mode === "signup" ? (
              <>
                <form className="mt-6 space-y-4" onSubmit={onSignup}>
                  <TextField name="name" label="Full name" required minLength={2} />
                  <TextField
                    name="email"
                    label="Email"
                    icon={Mail}
                    type="email"
                    required
                    placeholder="you@example.com"
                  />
                  <TextField
                    name="phone"
                    label="Phone"
                    icon={Phone}
                    type="tel"
                    required
                    placeholder="+2547XXXXXXXX"
                  />
                  <label className="block">
                    <span className="block text-[13px] font-medium text-mist mb-1.5">
                      Country or zone
                    </span>
                    <select
                      value={zoneId}
                      onChange={(e) => setZoneId(e.target.value)}
                      className="w-full rounded-md border border-line bg-panel py-2.5 px-3 text-sm"
                    >
                      {ZONES.map((z) => (
                        <option key={z.code} value={z.code}>
                          {z.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="block text-[13px] font-medium text-mist mb-1.5">
                      Vehicle
                    </span>
                    <select
                      value={vehicle}
                      onChange={(e) => setVehicle(e.target.value)}
                      className="w-full rounded-md border border-line bg-panel py-2.5 px-3 text-sm"
                    >
                      {VEHICLES.map((v) => (
                        <option key={v.value} value={v.value}>
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <TextField
                    name="capacity"
                    label="Passenger capacity (excluding driver)"
                    type="number"
                    min="1"
                    max="100"
                    step="1"
                    required={vehicle !== "none"}
                    disabled={vehicle === "none"}
                    placeholder={
                      vehicle === "none" ? "Select a vehicle first" : "e.g. 3"
                    }
                    value={vehicle === "none" ? "" : passengerCapacity}
                    onChange={(event) => setPassengerCapacity(event.target.value)}
                  />
                  <div className="flex flex-wrap gap-2">
                    {SKILL_OPTIONS.map(({ value, label }) => {
                      const on = skills.includes(value);
                      return (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={on}
                          onClick={() =>
                            setSkills((p) =>
                              on
                                ? p.filter((skill) => skill !== value)
                                : [...p, value]
                            )
                          }
                          className={`rounded-md border px-2.5 py-1 text-xs transition-colors ${
                            on
                              ? "border-amber/60 bg-amber/10 text-bone"
                              : "border-line text-slate"
                          }`}
                        >
                          {label}
                        </button>
                      );
                    })}
                  </div>
                  <PasswordField
                    name="password"
                    label="Password"
                    required
                    minLength={8}
                    placeholder="At least 8 characters"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-lg bg-amber py-2.5 text-sm font-semibold text-ink hover:bg-amber-bright disabled:opacity-60 transition-[background-color,opacity] duration-150 ease-monjed"
                  >
                    {busy ? "Creating & sending OTP…" : "Create volunteer account"}
                  </button>
                </form>
                <p className="mt-5 text-center text-sm text-slate">
                  Already registered?{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setMode("login");
                      setError("");
                    }}
                    className="text-amber hover:underline font-medium"
                  >
                    Log in
                  </button>
                </p>
              </>
            ) : (
              <>
                <form className="mt-6 space-y-4" onSubmit={onLogin}>
                  <TextField
                    name="identifier"
                    label="Email or phone"
                    icon={Mail}
                    required
                    minLength={3}
                    placeholder="you@example.com or +2547…"
                  />
                  <PasswordField name="password" label="Password" required minLength={1} />
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-lg bg-amber py-2.5 text-sm font-semibold text-ink hover:bg-amber-bright disabled:opacity-60 transition-[background-color,opacity] duration-150 ease-monjed"
                  >
                    {busy ? "Sending OTP…" : "Continue with Email OTP"}
                  </button>
                </form>
                <p className="mt-5 text-center text-sm text-slate space-x-1">
                  {mode === "staff" ? (
                    <button
                      type="button"
                      onClick={() => {
                        setMode("login");
                        setError("");
                      }}
                      className="text-amber hover:underline font-medium"
                    >
                      Volunteer login
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setMode("signup");
                          setError("");
                        }}
                        className="text-amber hover:underline font-medium"
                      >
                        Register as a volunteer
                      </button>
                      <span>·</span>
                      <button
                        type="button"
                        onClick={() => {
                          setMode("staff");
                          setError("");
                        }}
                        className="text-amber hover:underline font-medium"
                      >
                        Staff login
                      </button>
                    </>
                  )}
                </p>
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
