import { useEffect, useMemo, useState } from "react";

const hazards = ["flood", "earthquake", "fire", "gas"];
const languages = [
  { id: "EN", label: "English", speech: "en-US" },
  { id: "AR", label: "العربية", speech: "ar" },
  { id: "FR", label: "Français", speech: "fr-FR" },
  { id: "SW", label: "Kiswahili", speech: "sw-KE" },
];
const profiles = [
  { id: "standard", label: "Standard" },
  { id: "visual", label: "Visually Impaired Audio" },
  { id: "hearing", label: "Hearing Impaired Visual" },
  { id: "mobility", label: "Mobility Impaired" },
];
const messages = {
  flood: {
    EN: "Flood watch: move to higher ground. Avoid walking or driving through floodwater.",
    AR: "تنبيه فيضان: انتقل إلى أرض مرتفعة. تجنب عبور مياه الفيضان سيرًا أو بالسيارة.",
    FR: "Vigilance inondation : rejoignez un terrain élevé. Ne traversez pas les eaux de crue.",
    SW: "Tahadhari ya mafuriko: nenda sehemu ya juu. Usitembee au kuendesha gari kwenye maji ya mafuriko.",
  },
  earthquake: {
    EN: "Earthquake alert: Drop, Cover, and Hold On. Stay clear of windows.",
    AR: "تنبيه زلزال: انخفض واحتمِ وتمسك. ابتعد عن النوافذ.",
    FR: "Alerte séisme : baissez-vous, abritez-vous et tenez bon. Éloignez-vous des fenêtres.",
    SW: "Tahadhari ya tetemeko: Inama, Jisitiri na Ushikilie. Kaa mbali na madirisha.",
  },
  fire: {
    EN: "Fire alert: leave by the nearest safe exit. Do not use elevators.",
    AR: "تنبيه حريق: اخرج من أقرب مخرج آمن. لا تستخدم المصاعد.",
    FR: "Alerte incendie : sortez par la sortie sûre la plus proche. N'utilisez pas l'ascenseur.",
    SW: "Tahadhari ya moto: toka kupitia njia salama iliyo karibu. Usitumie lifti.",
  },
  gas: {
    EN: "Gas alert: leave the area. Do not use switches or open flames. Call emergency services from outside.",
    AR: "تنبيه غاز: غادر المنطقة. لا تستخدم المفاتيح أو اللهب. اتصل بالطوارئ من الخارج.",
    FR: "Alerte gaz : quittez la zone. N'actionnez aucun interrupteur et appelez les secours depuis l'extérieur.",
    SW: "Tahadhari ya gesi: ondoka eneo hilo. Usitumie swichi au moto. Piga huduma za dharura ukiwa nje.",
  },
};
const labels = {
  flood: "FLOOD WATCH",
  earthquake: "EARTHQUAKE ALERT",
  fire: "FIRE ALERT",
  gas: "GAS ALERT",
};
const makeHex = (seed, count) =>
  Array.from({ length: count }, (_, index) =>
    ((seed * 31 + index * 73 + 41) % 256).toString(16).padStart(2, "0")
  )
    .join("")
    .toUpperCase();

function ControlGroup({ title, values, active, onChange }) {
  return (
    <fieldset className="min-w-0 border-0 p-0">
      <legend className="mb-2 font-mono text-[10px] tracking-[0.14em] text-slate uppercase">
        {title}
      </legend>
      <div className="flex flex-wrap gap-1.5">
        {values.map((item) => {
          const id = typeof item === "string" ? item : item.id;
          const label = typeof item === "string" ? item : item.label;
          const isSelected = active === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChange(id)}
              aria-pressed={isSelected}
              className={`rounded-[2px] border px-3 py-1.5 text-xs transition-colors ${
                isSelected
                  ? "border-bone bg-bone text-night font-medium"
                  : "border-line bg-panel text-slate hover:border-bone/50 hover:text-bone"
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export default function AlertSimulator() {
  const [hazard, setHazard] = useState("flood");
  const [language, setLanguage] = useState("EN");
  const [profile, setProfile] = useState("standard");
  const [speaking, setSpeaking] = useState(false);
  const [copied, setCopied] = useState(false);

  const selectedLanguage =
    languages.find((item) => item.id === language) || languages[0];
  const message = messages[hazard][language];
  const packet = useMemo(
    () => ({
      cipher: makeHex(hazards.indexOf(hazard) * 100 + language.charCodeAt(0), 24),
      hmac: makeHex(hazards.indexOf(hazard) * 41 + profile.length, 16),
    }),
    [hazard, language, profile]
  );

  useEffect(
    () => () => {
      if (typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    },
    [hazard, language, profile]
  );

  const readAlert = () => {
    if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window))
      return;
    if (speaking) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.lang = selectedLanguage.speech;
    utterance.onend = () => setSpeaking(false);
    utterance.onerror = () => setSpeaking(false);
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const copyPacket = async () => {
    const text = `MONJED SIM PACKET\nAES-256-CTR ${packet.cipher}\nHMAC-SHA256 ${packet.hmac}\nSF7 AIRTIME 41.2 ms`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* Clipboard optional */
    }
  };

  const preview =
    profile === "visual"
      ? `${message} Audio readout is available below.`
      : profile === "hearing"
        ? `${labels[hazard]}. ${message}`
        : profile === "mobility"
          ? `${message} If movement is limited, shelter in place and signal your location to responders.`
          : message;

  return (
    <section
      className="border border-line bg-panel"
      aria-labelledby="alert-simulator-title"
    >
      <div className="border-b border-line p-6 sm:p-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] tracking-[0.16em] text-slate uppercase">
            03 · INTERACTIVE BROADCAST TERMINAL (SIMULATION)
          </p>
          <h2
            id="alert-simulator-title"
            className="mt-2 font-serif text-3xl sm:text-4xl text-bone"
          >
            Multi-Hazard &amp; Multilingual Alert Simulator
          </h2>
          <p className="mt-2 text-sm text-slate max-w-2xl">
            Inspect how deterministic backend safety templates adapt across four
            hazards, four languages, and four accessibility profiles without AI
            hallucination.
          </p>
        </div>
        <span className="font-mono text-[10px] tracking-[0.14em] uppercase border border-line px-3 py-1.5 text-teal">
          ZERO LLM HALLUCINATION · RULE TABLE
        </span>
      </div>

      <div className="grid gap-6 lg:grid-cols-3 border-b border-line p-6 sm:p-8 bg-night/40">
        <ControlGroup
          title="HAZARD"
          values={hazards}
          active={hazard}
          onChange={setHazard}
        />
        <ControlGroup
          title="LANGUAGE"
          values={languages.map((item) => ({
            id: item.id,
            label: `${item.id} · ${item.label}`,
          }))}
          active={language}
          onChange={setLanguage}
        />
        <ControlGroup
          title="ACCESSIBILITY PROFILE"
          values={profiles}
          active={profile}
          onChange={setProfile}
        />
      </div>

      <div className="grid lg:grid-cols-[1.15fr_1fr] divide-y lg:divide-y-0 lg:divide-x divide-line">
        {/* Alert Preview */}
        <div className="p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div>
            <p className="font-mono text-[10px] tracking-[0.14em] text-amber uppercase">
              BROADCAST OUTPUT · {labels[hazard]}
            </p>
            <p
              dir={language === "AR" ? "rtl" : "ltr"}
              lang={
                language === "AR"
                  ? "ar"
                  : language === "FR"
                    ? "fr"
                    : language === "SW"
                      ? "sw"
                      : "en"
              }
              className="mt-4 text-lg sm:text-xl leading-relaxed text-bone font-medium"
            >
              {preview}
            </p>
          </div>
          <div>
            <button
              type="button"
              onClick={readAlert}
              className="rounded-[2px] border border-bone px-4 py-2 font-mono text-xs text-bone hover:bg-bone hover:text-night transition-colors"
            >
              {speaking ? "Stop audio readout" : "Play audio readout"}
            </button>
          </div>
        </div>

        {/* Encrypted LoRa Wire Frame */}
        <div className="bg-[#0a0c10] text-[#c7c6c0] p-6 sm:p-8 font-mono text-[11px] flex flex-col justify-between gap-4">
          <div>
            <div className="flex items-center justify-between gap-3 border-b border-[#252a34] pb-3">
              <div>
                <p className="text-[#f4f3ef] uppercase tracking-[0.12em]">
                  ENCRYPTED LORA WIRE-PACKET PREVIEW
                </p>
                <p className="mt-1 text-[9px] text-[#8a909b]">
                  ILLUSTRATIVE FORMAT · AES-256-CTR + HMAC-SHA256
                </p>
              </div>
              <button
                type="button"
                onClick={copyPacket}
                className="rounded-[2px] border border-[#252a34] px-2.5 py-1 text-[10px] text-[#c7c6c0] hover:border-[#f4f3ef] hover:text-[#f4f3ef]"
              >
                {copied ? "Copied" : "Copy"}
              </button>
            </div>
            <div className="mt-4 space-y-2.5 overflow-x-auto">
              <p>
                <span className="text-[#8a909b]">HEADER</span> MONJED / SIM /{" "}
                {hazard.toUpperCase()} / {language}
              </p>
              <p className="break-all">
                <span className="text-[#8a909b]">AES-256-CTR</span>{" "}
                {packet.cipher}
              </p>
              <p className="break-all">
                <span className="text-[#8a909b]">HMAC-SHA256</span> {packet.hmac}
              </p>
              <p>
                <span className="text-[#8a909b]">AIRTIME</span> SF7 · 41.2 ms
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
