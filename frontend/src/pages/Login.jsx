import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Phone, MapPin, UserRound, Mail, ShieldCheck } from "lucide-react";
import { useAuth } from "../lib/auth.jsx";
import { useNavLoad } from "../components/PageLoader.jsx";
import TextField from "../components/ui/TextField.jsx";
import PasswordField from "../components/ui/PasswordField.jsx";
import OtpVerificationCard from "../components/auth/OtpVerificationCard.jsx";
import { ZONES } from "../data/zones.js";
import { ApiError } from "../lib/api.js";
import { EASE_COMMAND } from "../lib/motion.js";

function homeForRole(role, fallback = "/map") {
  if (role === "admin") return "/admin";
  if (role === "volunteer") return "/volunteer/dashboard";
  return fallback;
}

export default function LoginPage() {
  const {
    isSignedIn,
    session,
    loginAsUser,
    signupUser,
    verifyOtpCode,
    resendOtpCode,
  } = useAuth();
  const { go } = useNavLoad();
  const location = useLocation();
  const redirected = useRef(false);
  const [mode, setMode] = useState("login");
  const [error, setError] = useState("");
  const [countryCode, setCountryCode] = useState("KE");
  const [busy, setBusy] = useState(false);
  const [otpChallenge, setOtpChallenge] = useState(null);
  const [otpVerified, setOtpVerified] = useState(false);

  const afterLogin = location.state?.from || "/map";

  useEffect(() => {
    if (redirected.current || !isSignedIn) return;
    redirected.current = true;
    const dest = homeForRole(session?.role, afterLogin);
    go(dest, {
      replace: true,
      label:
        dest === "/admin"
          ? "Opening operations…"
          : dest === "/volunteer/dashboard"
            ? "Opening dashboard…"
            : "Opening your map…",
    });
  }, [isSignedIn, session, go, afterLogin]);

  async function onLogin(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const data = new FormData(e.target);
    try {
      const res = await loginAsUser(
        String(data.get("identifier") || "").trim(),
        String(data.get("password") || "")
      );
      if (res?.requires_otp) {
        setOtpChallenge(res);
        setOtpVerified(false);
        return;
      }
      redirected.current = true;
      const dest = homeForRole(res?.role, afterLogin);
      go(dest, {
        label:
          dest === "/admin"
            ? "Opening operations…"
            : dest === "/volunteer/dashboard"
              ? "Opening dashboard…"
              : "Opening your map…",
      });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : err.message || "Login failed"
      );
    } finally {
      setBusy(false);
    }
  }

  async function onSignup(e) {
    e.preventDefault();
    setError("");
    setBusy(true);
    const data = new FormData(e.target);
    const country = ZONES.find((c) => c.code === countryCode);
    try {
      const res = await signupUser({
        name: String(data.get("name") || "").trim(),
        email: String(data.get("email") || "").trim(),
        phone: String(data.get("phone") || "").trim(),
        password: String(data.get("password") || ""),
        country: country?.name || countryCode,
        countryCode,
        zone: String(data.get("zone") || "").trim(),
        notification_consent: true,
      });
      if (res?.requires_otp) {
        setOtpChallenge(res);
        setOtpVerified(false);
        return;
      }
      redirected.current = true;
      go(afterLogin, { label: "Opening your map…" });
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : err.message || "Signup failed"
      );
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
      const res = await verifyOtpCode(otpChallenge.otp_token, code, {
        extras: otpChallenge._extras || {},
      });
      setOtpVerified(true);
      const dest = homeForRole(res?.role, afterLogin);
      navTimerRef.current = setTimeout(() => {
        go(dest, {
          label:
            dest === "/admin"
              ? "Opening operations…"
              : dest === "/volunteer/dashboard"
                ? "Opening dashboard…"
                : "Opening your map…",
        });
      }, 380);
    } catch (err) {
      redirected.current = false;
      setError(
        err instanceof ApiError ? err.message : err.message || "Verification failed"
      );
    } finally {
      setBusy(false);
    }
  }

  async function onResendOtp() {
    if (!otpChallenge?.otp_token) return 60;
    setError("");
    try {
      const fresh = await resendOtpCode(otpChallenge.otp_token);
      setOtpChallenge((prev) => ({
        ...fresh,
        _extras: prev?._extras,
      }));
      return fresh?.resend_after_seconds || 60;
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : err.message || "Could not resend code."
      );
      throw err;
    }
  }

  return (
    <div className="mx-auto max-w-md px-5 sm:px-8 py-10 pb-16">
      <AnimatePresence mode="wait">
        {otpChallenge ? (
          <OtpVerificationCard
            key="otp-card"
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
            <p className="font-mono text-[11px] tracking-[0.18em] text-amber inline-flex items-center gap-1.5">
              <ShieldCheck size={13} /> SIGN IN · EMAIL OTP PROTECTED
            </p>
            <h1 className="mt-3 font-display text-3xl font-bold">
              {mode === "login" ? "Log in" : "Create your account"}
            </h1>
            <p className="mt-3 text-sm text-slate leading-relaxed">
              {mode === "login"
                ? "Log in with your email or phone. We verify every sign-in with a 6-digit email OTP."
                : "Register with email and country so MONJED can monitor your zone and send verified alerts."}
            </p>

            {error && (
              <p className="mt-4 text-sm text-crimson border border-crimson/30 bg-crimson/10 rounded-md px-3 py-2">
                {error}
              </p>
            )}

            {mode === "login" ? (
              <>
                <form onSubmit={onLogin} className="mt-6 space-y-4">
                  <TextField
                    label="Email or phone"
                    name="identifier"
                    icon={Mail}
                    required
                    minLength={3}
                    placeholder="you@example.com or +2547…"
                  />
                  <PasswordField label="Password" name="password" required minLength={1} />
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-lg bg-amber px-4 py-2.5 text-sm font-semibold text-ink hover:bg-amber-bright transition-colors disabled:opacity-60"
                  >
                    {busy ? "Sending OTP…" : "Continue with Email OTP"}
                  </button>
                </form>
                <p className="mt-5 text-center text-sm text-slate">
                  New here?{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setMode("signup");
                      setError("");
                    }}
                    className="text-amber hover:underline focus:outline-none font-medium"
                  >
                    Create an account
                  </button>
                </p>
              </>
            ) : (
              <>
                <form onSubmit={onSignup} className="mt-6 space-y-4">
                  <TextField
                    label="Full name"
                    name="name"
                    icon={UserRound}
                    required
                    minLength={2}
                  />
                  <TextField
                    label="Email"
                    name="email"
                    icon={Mail}
                    type="email"
                    required
                    placeholder="you@example.com"
                  />
                  <TextField
                    label="Phone (optional, for SMS alerts)"
                    name="phone"
                    icon={Phone}
                    type="tel"
                    placeholder="+254712345678"
                  />
                  <label className="block">
                    <span className="block text-xs font-mono tracking-wide text-slate mb-1.5">
                      Country (your home area)
                    </span>
                    <select
                      value={countryCode}
                      onChange={(e) => setCountryCode(e.target.value)}
                      className="w-full rounded-md border border-line bg-panel px-3 py-2.5 text-sm focus:outline-none focus:border-amber"
                      required
                    >
                      {ZONES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <TextField
                    label="Town / zone (optional)"
                    name="zone"
                    icon={MapPin}
                    placeholder="e.g. Kisumu, Mathare"
                  />
                  <PasswordField
                    label="Password"
                    name="password"
                    required
                    minLength={8}
                    placeholder="At least 8 characters"
                  />
                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-lg bg-amber px-4 py-2.5 text-sm font-semibold text-ink hover:bg-amber-bright transition-colors disabled:opacity-60"
                  >
                    {busy ? "Creating & sending OTP…" : "Create account"}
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
                    className="text-amber hover:underline focus:outline-none font-medium"
                  >
                    Log in
                  </button>
                </p>
              </>
            )}

            <p className="mt-7 pt-5 border-t border-line text-xs text-slate leading-relaxed">
              Volunteer or operations staff?{" "}
              <Link to="/volunteer" className="text-amber hover:underline">
                Use the volunteer / ops sign-in
              </Link>
              .
            </p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
