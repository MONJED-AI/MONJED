import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Volume2, Square, Copy, Check, Bell, Smartphone, Globe2, Radio } from "lucide-react";
import { useLanguage } from "../../lib/i18n.jsx";

const HAZARDS = [
  {
    id: "flood",
    label: "Flood",
    badge: "Flood warning",
    severity: "crimson",
    cap: { level: "Severe", urgency: "Immediate", certainty: "Observed", window: "Act now" },
  },
  {
    id: "earthquake",
    label: "Earthquake",
    badge: "Earthquake alert",
    severity: "crimson",
    cap: { level: "Extreme", urgency: "Immediate", certainty: "Observed", window: "Immediate cover" },
  },
  {
    id: "storm",
    label: "Severe storm",
    badge: "Severe storm warning",
    severity: "warn",
    cap: { level: "Severe", urgency: "Expected", certainty: "Likely", window: "Next 2 hours" },
  },
  {
    id: "heat",
    label: "Extreme heat",
    badge: "Extreme heat advisory",
    severity: "warn",
    cap: { level: "Moderate", urgency: "Expected", certainty: "Likely", window: "Midday peak" },
  },
  {
    id: "landslide",
    label: "Landslide",
    badge: "Landslide advisory",
    severity: "amber",
    cap: { level: "Severe", urgency: "Immediate", certainty: "Likely", window: "Leave slopes" },
  },
];

const LANGUAGES = [
  { id: "EN", label: "English", speech: "en-US", dir: "ltr", lang: "en" },
  { id: "AR", label: "العربية", speech: "ar-EG", dir: "rtl", lang: "ar" },
  { id: "FR", label: "Français", speech: "fr-FR", dir: "ltr", lang: "fr" },
  { id: "SW", label: "Kiswahili", speech: "sw-KE", dir: "ltr", lang: "sw" },
];

const PROFILES = [
  { id: "standard", label: "Standard" },
  { id: "visual", label: "Audio guidance" },
  { id: "hearing", label: "Visual captions" },
  { id: "mobility", label: "Mobility support" },
];

const MESSAGES = {
  flood: {
    EN: "Flood Warning: Move to higher ground now. Do not walk, swim, or drive through moving floodwater.",
    AR: "تحذير من فيضان: انتقل إلى أرض مرتفعة فورًا. لا تمشِ ولا تقد سيارتك عبر مياه الفيضان الجارية.",
    FR: "Alerte inondation : rejoignez immédiatement un terrain élevé. Ne marchez pas et ne conduisez pas dans les eaux de crue.",
    SW: "Onyo la Mafuriko: Hamia sehemu ya juu sasa. Usitembee wala kuendesha gari ndani ya maji yanayotiririka.",
  },
  earthquake: {
    EN: "Earthquake Alert: Drop, Cover, and Hold On until shaking stops. Stay away from windows, glass, and outside walls.",
    AR: "تنبيه زلزال: انخفض واحتمِ وتمسك حتى يتوقف الاهتزاز. ابتعد عن النوافذ والزجاج والجدران الخارجية.",
    FR: "Alerte séisme : baissez-vous, abritez-vous et tenez bon jusqu'à la fin des secousses. Éloignez-vous des fenêtres et des murs extérieurs.",
    SW: "Tahadhari ya Tetemeko: Inama, Jisitiri na Ushikilie hadi mtikisiko usimame. Kaa mbali na madirisha na kuta za nje.",
  },
  storm: {
    EN: "Severe Storm Warning: Shelter indoors away from windows and low-lying coasts. Avoid downed power lines and flooded roads.",
    AR: "تحذير من عاصفة شديدة: احتمِ داخل مبنى آمن بعيدًا عن النوافذ والمناطق الساحلية المنخفضة. تجنب أسلاك الكهرباء الساقطة والطرق المغمورة.",
    FR: "Alerte tempête violente : mettez-vous à l'abri à l'intérieur, loin des fenêtres et du littoral bas. Évitez les câbles tombés et les routes inondées.",
    SW: "Onyo la Dhoruba Kali: Jifiche ndani mbali na madirisha na maeneo ya pwani ya chini. Epuka nyaya zilizoanguka na barabara zilizojaa maji.",
  },
  heat: {
    EN: "Extreme Heat Advisory: Stay in shade or cool indoor spaces during midday hours. Drink water regularly and check on older neighbors.",
    AR: "إرشاد موجة حر شديدة: ابقَ في الظل أو في أماكن باردة خلال ساعات الظهيرة. اشرب الماء بانتظام واطمئن على كبار السن.",
    FR: "Avis de chaleur extrême : restez à l'ombre ou dans un lieu frais aux heures les plus chaudes. Buvez de l'eau régulièrement et prenez des nouvelles des personnes âgées.",
    SW: "Taarifa ya Joto Kali: Kaa kivulini au ndani mahali penye ubaridi saa za mchana. Kunywa maji mara kwa mara na wajali wazee walio karibu.",
  },
  landslide: {
    EN: "Landslide Advisory: Heavy rain has saturated local slopes. Move away from steep hillsides, valleys, and cracking ground immediately.",
    AR: "إرشاد انهيار أرضي: الأمطار الغزيرة شبّعت المنحدرات المحلية. ابتعد فورًا عن السفوح شديدة الانحدار والأودية ومناطق تشقق التربة.",
    FR: "Avis de glissement de terrain : les fortes pluies ont saturé les pentes. Éloignez-vous immédiatement des versants abrupts et des sols fissurés.",
    SW: "Taarifa ya Maporomoko ya Ardhi: Mvua kubwa imelowanisha miteremko. Ondoka haraka karibu na vilima vikali na ardhi yenye nyufa.",
  },
};

const ACTION_STEPS = {
  flood: [
    "Move family members and essential documents to upper floors or higher ground.",
    "Disconnect ground-level electrical appliances only if safe and dry.",
    "Avoid bridges and roads covered by fast-moving water.",
  ],
  earthquake: [
    "Stay indoors until shaking stops completely; expect aftershocks.",
    "Once safe, inspect for gas smells, damaged wiring, or structural cracks.",
    "Keep phone lines clear for urgent emergency calls; use text messages.",
  ],
  storm: [
    "Bring loose outdoor items inside and secure shutters or heavy curtains.",
    "Charge phones and keep a flashlight and drinking water within reach.",
    "Wait for official all-clear updates before clearing fallen branches.",
  ],
  heat: [
    "Limit outdoor labor and travel between late morning and late afternoon.",
    "Check on infants, older adults, and neighbors without cooling.",
    "Seek medical help immediately for dizziness, confusion, or fainting.",
  ],
  landslide: [
    "Listen for unusual rumbling sounds or cracking trees along nearby slopes.",
    "Evacuate uphill or perpendicular to the path of potential debris flow.",
    "Report blocked roads or damaged retaining walls to local responders.",
  ],
};

function SegmentedControl({ idPrefix, title, items, active, onChange, reduced }) {
  const activeIdx = Math.max(
    0,
    items.findIndex((item) => item.id === active)
  );

  function onKeyDown(event) {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const delta = event.key === "ArrowRight" ? 1 : -1;
    const next = items[(activeIdx + delta + items.length) % items.length];
    onChange(next.id);
    document.getElementById(`${idPrefix}-${next.id}`)?.focus();
  }

  return (
    <div className="min-w-0">
      <p
        id={`${idPrefix}-label`}
        className="mb-2 text-[13px] font-semibold text-mist"
      >
        {title}
      </p>
      <div
        role="tablist"
        aria-labelledby={`${idPrefix}-label`}
        onKeyDown={onKeyDown}
        className="inline-flex max-w-full flex-wrap rounded-lg border border-line bg-raised/70 p-1 gap-0.5"
      >
        {items.map((item) => {
          const isSelected = active === item.id;
          return (
            <button
              key={item.id}
              id={`${idPrefix}-${item.id}`}
              type="button"
              role="tab"
              aria-selected={isSelected}
              tabIndex={isSelected ? 0 : -1}
              onClick={() => onChange(item.id)}
              className={`relative rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors duration-150 ease-monjed ${
                isSelected ? "text-bone font-semibold" : "text-slate hover:text-bone"
              }`}
            >
              {isSelected && (
                <motion.span
                  layoutId={`${idPrefix}-pill`}
                  transition={
                    reduced
                      ? { duration: 0 }
                      : { type: "spring", stiffness: 450, damping: 34 }
                  }
                  className="absolute inset-0 rounded-md bg-panel shadow-xs border border-line/60"
                />
              )}
              <span className="relative z-10">{item.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function AlertSimulator() {
  const { lang: siteLang, t } = useLanguage();
  const reduced = Boolean(useReducedMotion());
  const siteLangCode = siteLang.toUpperCase();
  const [hazard, setHazard] = useState("flood");
  const [overrideLanguage, setOverrideLanguage] = useState(null);
  const [profile, setProfile] = useState("standard");
  const [speaking, setSpeaking] = useState(false);
  const [progress, setProgress] = useState(0);
  const [copied, setCopied] = useState(false);
  const audioRef = useRef(null);
  const prevSiteLangRef = useRef(siteLangCode);

  useEffect(() => {
    if (prevSiteLangRef.current !== siteLangCode) {
      prevSiteLangRef.current = siteLangCode;
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current.currentTime = 0;
        audioRef.current = null;
      }
      if (typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
      setOverrideLanguage(null);
      setSpeaking(false);
      setProgress(0);
    }
  }, [siteLangCode]);

  const language = overrideLanguage || siteLangCode;

  const selectedHazard = HAZARDS.find((h) => h.id === hazard) || HAZARDS[0];
  const selectedLanguage =
    LANGUAGES.find((item) => item.id === language) || LANGUAGES[0];
  const message = MESSAGES[hazard][language];

  const stopPlayback = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    if (typeof window !== "undefined" && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
    setSpeaking(false);
    setProgress(0);
  };

  useEffect(() => {
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (typeof window !== "undefined" && window.speechSynthesis) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleHazardChange = (next) => {
    stopPlayback();
    setHazard(next);
  };

  const handleLanguageChange = (next) => {
    stopPlayback();
    setOverrideLanguage(next);
  };

  const handleProfileChange = (next) => {
    stopPlayback();
    setProfile(next);
  };

  const fallbackSpeech = () => {
    if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) {
      setSpeaking(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.lang = selectedLanguage.speech;
    utterance.onend = () => {
      setSpeaking(false);
      setProgress(0);
    };
    utterance.onerror = () => {
      setSpeaking(false);
      setProgress(0);
    };
    setSpeaking(true);
    window.speechSynthesis.speak(utterance);
  };

  const readAlert = () => {
    if (speaking) {
      stopPlayback();
      return;
    }
    stopPlayback();

    const src = `/audio/alerts/${hazard}_${language.toLowerCase()}.mp3`;
    const audio = new Audio(src);
    audio.preload = "auto";
    audioRef.current = audio;

    audio.ontimeupdate = () => {
      if (audio.duration && Number.isFinite(audio.duration)) {
        setProgress(Math.min(100, (audio.currentTime / audio.duration) * 100));
      }
    };
    audio.onended = () => {
      if (audioRef.current === audio) {
        audioRef.current = null;
      }
      setSpeaking(false);
      setProgress(0);
    };
    audio.onerror = () => {
      if (audioRef.current === audio) {
        audioRef.current = null;
      }
      fallbackSpeech();
    };

    setSpeaking(true);
    setProgress(0);
    audio.play().catch(() => {
      if (audioRef.current === audio) {
        audioRef.current = null;
      }
      fallbackSpeech();
    });
  };

  const preview =
    profile === "visual"
      ? `${message} Spoken audio guidance is enabled below.`
      : profile === "hearing"
        ? `${selectedHazard.badge}: ${message}`
        : profile === "mobility"
          ? `${message} If you cannot leave safely on your own, shelter in the safest room available and send a help request so local responders know your location.`
          : message;

  const copyBulletin = async () => {
    const text = `MONJED Public Bulletin (${selectedHazard.badge} · ${selectedLanguage.label})\n${preview}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      /* Clipboard optional */
    }
  };

  const bannerBg =
    selectedHazard.severity === "crimson"
      ? "bg-crimson"
      : selectedHazard.severity === "warn"
        ? "bg-warn"
        : "bg-amber";

  return (
    <div aria-labelledby="alert-simulator-title">
      <motion.div
        initial={reduced ? false : { opacity: 0, y: 16 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.25 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="max-w-2xl"
      >
        <h2
          id="alert-simulator-title"
          className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-bone"
        >
          {t.alertSim.heading}
        </h2>
        <p className="mt-3 text-base text-slate leading-relaxed">
          {t.alertSim.body}
        </p>
      </motion.div>

      <div className="mt-10 grid lg:grid-cols-[0.95fr_1.05fr] gap-10 items-start">
        {/* Controls Column */}
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.45, delay: reduced ? 0 : 0.06, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-6"
        >
          <SegmentedControl
            idPrefix="alert-hazard"
            title={t.alertSim.hazardType}
            items={HAZARDS}
            active={hazard}
            onChange={handleHazardChange}
            reduced={reduced}
          />
          <SegmentedControl
            idPrefix="alert-lang"
            title={t.alertSim.language}
            items={LANGUAGES}
            active={language}
            onChange={handleLanguageChange}
            reduced={reduced}
          />
          <SegmentedControl
            idPrefix="alert-profile"
            title={t.alertSim.accessibility}
            items={PROFILES}
            active={profile}
            onChange={handleProfileChange}
            reduced={reduced}
          />

          <div className="border-t border-line pt-5 space-y-2.5">
            <p className="text-[13px] font-semibold text-mist">
              {t.alertSim.howAlertsReach}
            </p>
            <ul className="space-y-2 text-[13px] text-slate">
              {[
                { icon: Smartphone, text: t.alertSim.reach1 },
                { icon: Globe2, text: t.alertSim.reach2 },
                { icon: Radio, text: t.alertSim.reach3 },
              ].map((row, idx) => (
                <motion.li
                  key={row.text}
                  initial={reduced ? false : { opacity: 0, x: -8 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{
                    duration: 0.34,
                    delay: reduced ? 0 : 0.12 + idx * 0.06,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="group flex items-center gap-2.5"
                >
                  <row.icon
                    size={15}
                    className="shrink-0 text-amber transition-transform duration-200 ease-monjed group-hover:scale-110"
                  />
                  <span>{row.text}</span>
                </motion.li>
              ))}
            </ul>
          </div>
        </motion.div>

        {/* Live Bulletin Specimen */}
        <motion.div
          initial={reduced ? false : { opacity: 0, y: 20, scale: 0.985 }}
          whileInView={{ opacity: 1, y: 0, scale: 1 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.5, delay: reduced ? 0 : 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="overflow-hidden rounded-xl border border-line bg-panel shadow-sm"
          aria-live="polite"
        >
          <div
            className={`${bannerBg} relative overflow-hidden px-5 py-3.5 text-white flex items-center justify-between gap-3 transition-colors duration-300 ease-monjed`}
          >
            {!reduced && (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-white/15 to-transparent footer-horizon-sweep"
              />
            )}
            <span className="relative z-10 inline-flex items-center gap-2.5 text-sm font-semibold">
              <span className="relative flex h-5 w-5 items-center justify-center">
                {!reduced && (
                  <span className="absolute inset-0 rounded-full bg-white/35 animate-ping opacity-60" />
                )}
                <Bell size={15} className="relative" />
              </span>
              <AnimatePresence mode="wait" initial={false}>
                <motion.span
                  key={selectedHazard.badge}
                  initial={reduced ? false : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduced ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.18 }}
                >
                  {selectedHazard.badge}
                </motion.span>
              </AnimatePresence>
            </span>
            <span className="relative z-10 text-[13px] font-medium opacity-95">
              {t.alertSim.sampleBulletin} · {selectedLanguage.label}
            </span>
          </div>

          <div className="p-6 space-y-5">
            {/* CAP 3-second scan bar: Severity · Urgency · Certainty · Action window */}
            <AnimatePresence mode="wait" initial={false}>
              <motion.dl
                key={`cap-${hazard}`}
                initial={reduced ? false : { opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduced ? undefined : { opacity: 0, y: -4 }}
                transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                className="grid grid-cols-2 sm:grid-cols-4 gap-3 border-b border-line pb-4 text-[13px]"
              >
                <div>
                  <dt className="text-slate">{t.alertSim.severity}</dt>
                  <dd className="mt-0.5 font-semibold text-bone">{selectedHazard.cap.level}</dd>
                </div>
                <div>
                  <dt className="text-slate">{t.alertSim.urgency}</dt>
                  <dd className="mt-0.5 font-semibold text-bone">{selectedHazard.cap.urgency}</dd>
                </div>
                <div>
                  <dt className="text-slate">{t.alertSim.certainty}</dt>
                  <dd className="mt-0.5 font-semibold text-bone">{selectedHazard.cap.certainty}</dd>
                </div>
                <div>
                  <dt className="text-slate">{t.alertSim.actionWindow}</dt>
                  <dd className="mt-0.5 font-semibold text-amber">{selectedHazard.cap.window}</dd>
                </div>
              </motion.dl>
            </AnimatePresence>

            <AnimatePresence mode="wait" initial={false}>
              <motion.p
                key={`msg-${hazard}-${language}-${profile}`}
                initial={reduced ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reduced ? undefined : { opacity: 0, y: -6 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                dir={selectedLanguage.dir}
                lang={selectedLanguage.lang}
                className="text-lg sm:text-xl font-medium leading-relaxed text-bone"
              >
                {preview}
              </motion.p>
            </AnimatePresence>

            <div className="border-t border-line pt-5">
              <p className="text-[13px] font-semibold text-bone">
                {t.alertSim.recommendedSteps}
              </p>
              <ul className="mt-3 space-y-2 text-sm text-mist">
                {ACTION_STEPS[hazard].map((step, idx) => (
                  <motion.li
                    key={`${hazard}-${step}`}
                    initial={reduced ? false : { opacity: 0, x: 8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{
                      duration: 0.24,
                      delay: reduced ? 0 : idx * 0.05,
                      ease: [0.22, 1, 0.36, 1],
                    }}
                    className="flex gap-2.5"
                  >
                    <span className="text-amber font-bold" aria-hidden="true">
                      •
                    </span>
                    <span>{step}</span>
                  </motion.li>
                ))}
              </ul>
            </div>

            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center gap-3">
                <motion.button
                  type="button"
                  whileTap={reduced ? undefined : { scale: 0.97 }}
                  onClick={readAlert}
                  className="inline-flex items-center gap-2 rounded-lg bg-amber px-4 py-2 text-[13px] font-semibold text-white hover:bg-amber-bright transition-colors duration-150 ease-monjed"
                >
                  {speaking ? <Square size={13} /> : <Volume2 size={14} />}
                  {speaking ? t.alertSim.stop : t.alertSim.listen}
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={reduced ? undefined : { scale: 0.97 }}
                  onClick={copyBulletin}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-panel px-3.5 py-2 text-[13px] font-medium text-mist hover:border-amber hover:text-bone transition-colors duration-150 ease-monjed"
                >
                  {copied ? <Check size={14} className="text-teal" /> : <Copy size={14} />}
                  {copied ? t.alertSim.copied : t.alertSim.copy}
                </motion.button>
                {speaking && (
                  <span className="inline-flex items-center gap-2 text-[13px] font-medium text-amber">
                    <span className="inline-flex items-end gap-0.5 h-4" aria-hidden="true">
                      {[0, 1, 2, 3, 4].map((bar) => (
                        <motion.span
                          key={bar}
                          animate={
                            reduced
                              ? { scaleY: 0.7 }
                              : {
                                  scaleY: [0.35, 1, 0.45, 0.9, 0.35],
                                }
                          }
                          transition={{
                            duration: 0.85 + bar * 0.08,
                            repeat: Infinity,
                            ease: "easeInOut",
                            delay: bar * 0.1,
                          }}
                          className="w-[3px] h-full origin-bottom rounded-full bg-amber"
                        />
                      ))}
                    </span>
                    {t.alertSim.voiceBroadcast} ({selectedLanguage.label})
                  </span>
                )}
              </div>

              {speaking && (
                <div
                  className="h-1.5 w-full overflow-hidden rounded-full bg-raised"
                  role="progressbar"
                  aria-valuenow={Math.round(progress)}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Broadcast audio playback progress"
                >
                  <div
                    className="h-full rounded-full bg-amber transition-[width] duration-150 ease-linear"
                    style={{ width: `${Math.max(4, progress)}%` }}
                  />
                </div>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
