import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ShieldCheck,
  Mail,
  RefreshCw,
  ArrowLeft,
  CheckCircle2,
  Loader2,
  AlertCircle,
} from "lucide-react";
import { EASE_COMMAND, SPRING_SNAPPY } from "../../lib/motion.js";

export default function OtpVerificationCard({
  email = "",
  message = "",
  emailProvider = "none",
  resendAfterSeconds = 60,
  busy = false,
  verified = false,
  error = "",
  onVerify,
  onResend,
  onBack,
}) {
  const [digits, setDigits] = useState(["", "", "", "", "", ""]);
  const [cooldown, setCooldown] = useState(resendAfterSeconds);
  const [resending, setResending] = useState(false);
  const [resendNotice, setResendNotice] = useState("");
  const inputsRef = useRef([]);
  const submittingRef = useRef(false);

  useEffect(() => {
    inputsRef.current[0]?.focus();
  }, []);

  const hasCooldown = cooldown > 0;
  useEffect(() => {
    if (!hasCooldown) return;
    const id = setInterval(() => {
      setCooldown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [hasCooldown]);

  async function submitCode(val) {
    if (submittingRef.current || busy || typeof onVerify !== "function") return;
    submittingRef.current = true;
    try {
      await onVerify(val);
    } finally {
      submittingRef.current = false;
    }
  }

  const code = digits.join("");
  const complete = code.length === 6;

  function updateDigit(idx, raw) {
    const cleaned = String(raw || "").replace(/\D/g, "");
    if (!cleaned) {
      const next = [...digits];
      next[idx] = "";
      setDigits(next);
      return;
    }
    if (cleaned.length > 1) {
      const chars = cleaned.slice(0, 6).split("");
      const next = ["", "", "", "", "", ""];
      chars.forEach((ch, i) => {
        next[i] = ch;
      });
      setDigits(next);
      const focusIdx = Math.min(chars.length, 5);
      inputsRef.current[focusIdx]?.focus();
      if (chars.length === 6) {
        void submitCode(next.join(""));
      }
      return;
    }
    const next = [...digits];
    next[idx] = cleaned;
    setDigits(next);
    if (idx < 5) {
      inputsRef.current[idx + 1]?.focus();
    }
  }

  function handleKeyDown(idx, e) {
    if (e.key === "Backspace") {
      if (!digits[idx] && idx > 0) {
        const next = [...digits];
        next[idx - 1] = "";
        setDigits(next);
        inputsRef.current[idx - 1]?.focus();
      }
    } else if (e.key === "ArrowLeft" && idx > 0) {
      e.preventDefault();
      inputsRef.current[idx - 1]?.focus();
    } else if (e.key === "ArrowRight" && idx < 5) {
      e.preventDefault();
      inputsRef.current[idx + 1]?.focus();
    }
  }

  function handlePaste(e) {
    e.preventDefault();
    const pasted = (e.clipboardData?.getData("text") || "").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    const next = ["", "", "", "", "", ""];
    pasted.split("").forEach((ch, i) => {
      next[i] = ch;
    });
    setDigits(next);
    inputsRef.current[Math.min(pasted.length, 5)]?.focus();
    if (pasted.length === 6) {
      void submitCode(pasted);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!complete || busy) return;
    await submitCode(code);
  }

  async function handleResendClick() {
    if (cooldown > 0 || resending || typeof onResend !== "function") return;
    setResending(true);
    setResendNotice("");
    try {
      const nextWait = await onResend();
      setCooldown(Number(nextWait) || 60);
      setDigits(["", "", "", "", "", ""]);
      setResendNotice("A fresh 6-digit code has been sent to your email.");
      inputsRef.current[0]?.focus();
    } catch {
      // Error surfaced via parent error prop
    } finally {
      setResending(false);
    }
  }

  const mm = String(Math.floor(cooldown / 60)).padStart(2, "0");
  const ss = String(cooldown % 60).padStart(2, "0");

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.3, ease: EASE_COMMAND }}
      className="rounded-2xl border border-line bg-panel/80 backdrop-blur-sm p-6 sm:p-7 shadow-xl shadow-black/10"
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-teal/40 bg-teal/10 px-3 py-1 text-xs font-semibold text-teal">
          <ShieldCheck size={13} /> 2-step verification
        </span>
        {emailProvider && emailProvider !== "none" && (
          <span className="text-xs text-slate">
            via {emailProvider.replace("_", " ")}
          </span>
        )}
      </div>

      <h2 className="mt-4 font-display text-2xl font-bold">
        Verify your email
      </h2>

      <p className="mt-2 text-sm text-slate leading-relaxed">
        {message || `Enter the 6-digit verification code sent to ${email}.`}
      </p>

      <div className="mt-3 inline-flex items-center gap-2 rounded-lg border border-line bg-raised/60 px-3 py-1.5 text-[13px] text-mist">
        <Mail size={14} className="text-amber shrink-0" />
        <span>{email}</span>
      </div>

      <AnimatePresence mode="wait">
        {error && (
          <motion.div
            key={`err-${error}`}
            role="alert"
            initial={{ opacity: 0, x: -6 }}
            animate={{ opacity: 1, x: [0, -7, 7, -4, 4, 0] }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35 }}
            className="mt-4 flex items-start gap-2 rounded-lg border border-crimson/40 bg-crimson/10 px-3 py-2.5 text-sm text-crimson"
          >
            <AlertCircle size={16} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </motion.div>
        )}
        {!error && resendNotice && (
          <motion.p
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mt-4 rounded-lg border border-teal/40 bg-teal/10 px-3 py-2 text-xs text-teal"
          >
            {resendNotice}
          </motion.p>
        )}
      </AnimatePresence>

      {verified ? (
        <motion.div
          initial={{ scale: 0.9, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={SPRING_SNAPPY}
          className="mt-6 flex flex-col items-center justify-center rounded-xl border border-teal/40 bg-teal/10 py-8 text-teal"
        >
          <CheckCircle2 size={40} />
          <p className="mt-3 font-display text-lg font-bold">Verified, signing you in</p>
        </motion.div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-6 space-y-5">
          <div
            className="grid grid-cols-6 gap-2 sm:gap-2.5"
            onPaste={handlePaste}
            aria-label="6-digit verification code"
          >
            {digits.map((val, idx) => (
              <input
                key={idx}
                ref={(el) => {
                  inputsRef.current[idx] = el;
                }}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                autoComplete={idx === 0 ? "one-time-code" : "off"}
                aria-label={`Digit ${idx + 1} of 6`}
                value={val}
                onChange={(e) => updateDigit(idx, e.target.value)}
                onKeyDown={(e) => handleKeyDown(idx, e)}
                disabled={busy}
                className={`h-13 sm:h-14 w-full rounded-xl border text-center font-display text-xl sm:text-2xl font-bold tabular-nums transition-[border-color,background-color,box-shadow] duration-150 ease-monjed focus:outline-none ${
                  val
                    ? "border-amber bg-amber/10 text-bone shadow-sm shadow-amber/15"
                    : "border-line bg-night/70 text-bone hover:border-amber/50"
                } focus:border-amber focus:ring-2 focus:ring-amber/30`}
              />
            ))}
          </div>

          <button
            type="submit"
            disabled={!complete || busy}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-amber px-4 py-3 text-sm font-semibold text-ink hover:bg-amber-bright transition-[background-color,opacity] duration-150 ease-monjed disabled:opacity-50"
          >
            {busy ? (
              <>
                <Loader2 size={16} className="animate-spin" /> Verifying code…
              </>
            ) : (
              "Confirm & continue"
            )}
          </button>

          <div className="flex items-center justify-between gap-2 pt-1 text-xs">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1 text-slate hover:text-bone transition-colors"
            >
              <ArrowLeft size={13} /> Back
            </button>

            {cooldown > 0 ? (
              <span className="text-slate tabular-nums">
                Resend in {mm}:{ss}
              </span>
            ) : (
              <button
                type="button"
                onClick={handleResendClick}
                disabled={resending}
                className="inline-flex items-center gap-1.5 font-medium text-amber hover:underline disabled:opacity-50"
              >
                <RefreshCw size={12} className={resending ? "animate-spin" : ""} />
                {resending ? "Sending…" : "Resend code"}
              </button>
            )}
          </div>
        </form>
      )}
    </motion.div>
  );
}
