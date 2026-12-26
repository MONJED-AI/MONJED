import { useEffect, useState } from "react";
import { Volume2, Square, Copy, Check, Bell, Smartphone, Globe2, Radio } from "lucide-react";

const HAZARDS = [
  { id: "flood", label: "Flood", badge: "Flood Warning", severity: "crimson" },
  { id: "earthquake", label: "Earthquake", badge: "Earthquake Alert", severity: "crimson" },
  { id: "storm", label: "Severe Storm", badge: "Severe Storm Warning", severity: "warn" },
  { id: "heat", label: "Extreme Heat", badge: "Extreme Heat Advisory", severity: "warn" },
  { id: "landslide", label: "Landslide", badge: "Landslide Advisory", severity: "amber" },
];

const LANGUAGES = [
  { id: "EN", label: "English", speech: "en-US", dir: "ltr", lang: "en" },
  { id: "AR", label: "العربية", speech: "ar", dir: "rtl", lang: "ar" },
  { id: "FR", label: "Français", speech: "fr-FR", dir: "ltr", lang: "fr" },
  { id: "SW", label: "Kiswahili", speech: "sw-KE", dir: "ltr", lang: "sw" },
];

const PROFILES = [
  { id: "standard", label: "Standard" },
  { id: "visual", label: "Audio Guidance" },
  { id: "hearing", label: "Visual Captions" },
  { id: "mobility", label: "Mobility Support" },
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

function OptionGroup({ title, items, active, onChange }) {
  return (
    <fieldset className="min-w-0 border-0 p-0">
      <legend className="mb-2.5 text-xs font-semibold text-mist">
        {title}
      </legend>
      <div className="flex flex-wrap gap-2">
        {items.map((item) => {
          const isSelected = active === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onChange(item.id)}
              aria-pressed={isSelected}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                isSelected
                  ? "border-amber bg-amber text-white"
                  : "border-line bg-panel text-mist hover:border-amber/60 hover:text-bone"
              }`}
            >
              {item.label}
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

  const selectedHazard = HAZARDS.find((h) => h.id === hazard) || HAZARDS[0];
  const selectedLanguage =
    LANGUAGES.find((item) => item.id === language) || LANGUAGES[0];
  const message = MESSAGES[hazard][language];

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

  const preview =
    profile === "visual"
      ? `${message} Spoken audio guidance is enabled below.`
      : profile === "hearing"
        ? `${selectedHazard.badge} — ${message}`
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
    <section aria-labelledby="alert-simulator-title">
      <div className="max-w-2xl">
        <p className="text-xs font-semibold text-amber">
          Public Alert Preview
        </p>
        <h2
          id="alert-simulator-title"
          className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-bone"
        >
          Clear safety warnings in four languages
        </h2>
        <p className="mt-3 text-base text-slate leading-relaxed">
          Preview how MONJED formats official hazard bulletins across different
          emergencies, languages, and accessibility preferences so every
          household receives instructions they can act on immediately.
        </p>
      </div>

      <div className="mt-8 grid lg:grid-cols-[0.95fr_1.05fr] gap-8 items-start">
        {/* Controls Panel */}
        <div className="rounded-xl border border-line bg-panel p-6 space-y-6">
          <OptionGroup
            title="Hazard type"
            items={HAZARDS}
            active={hazard}
            onChange={setHazard}
          />
          <OptionGroup
            title="Language"
            items={LANGUAGES}
            active={language}
            onChange={setLanguage}
          />
          <OptionGroup
            title="Accessibility format"
            items={PROFILES}
            active={profile}
            onChange={setProfile}
          />

          <div className="border-t border-line pt-5 space-y-2.5">
            <p className="text-xs font-semibold text-mist">
              How alerts reach communities
            </p>
            <ul className="space-y-2 text-xs text-slate">
              <li className="flex items-center gap-2.5">
                <Smartphone size={14} className="shrink-0 text-amber" />
                <span>Short text bulletins formatted for basic mobile phones</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Globe2 size={14} className="shrink-0 text-amber" />
                <span>Live web map banners with spoken audio and visual captions</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Radio size={14} className="shrink-0 text-amber" />
                <span>Relayed through off-grid field stations and community notices</span>
              </li>
            </ul>
          </div>
        </div>

        {/* Realistic Public Alert Bulletin Card */}
        <div
          className="overflow-hidden rounded-xl border border-line bg-panel shadow-sm"
          aria-live="polite"
        >
          <div
            className={`${bannerBg} px-5 py-3.5 text-white flex items-center justify-between gap-3`}
          >
            <span className="inline-flex items-center gap-2 text-xs font-semibold tracking-wide uppercase">
              <Bell size={14} />
              {selectedHazard.badge}
            </span>
            <span className="text-[11px] font-medium opacity-90">
              Sample Bulletin · {selectedLanguage.label}
            </span>
          </div>

          <div className="p-6 space-y-6">
            <p
              dir={selectedLanguage.dir}
              lang={selectedLanguage.lang}
              className="text-lg sm:text-xl font-medium leading-relaxed text-bone"
            >
              {preview}
            </p>

            <div className="rounded-lg bg-raised/60 border border-line p-4">
              <p className="text-xs font-semibold text-bone">
                Recommended immediate steps
              </p>
              <ul className="mt-2.5 space-y-1.5 text-sm text-mist">
                {ACTION_STEPS[hazard].map((step) => (
                  <li key={step} className="flex gap-2">
                    <span className="text-amber font-bold" aria-hidden="true">
                      •
                    </span>
                    <span>{step}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                type="button"
                onClick={readAlert}
                className="inline-flex items-center gap-2 rounded-lg bg-amber px-4 py-2 text-xs font-semibold text-white hover:bg-amber-bright transition-colors"
              >
                {speaking ? <Square size={13} /> : <Volume2 size={14} />}
                {speaking ? "Stop audio" : "Listen to alert"}
              </button>
              <button
                type="button"
                onClick={copyBulletin}
                className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-panel px-3.5 py-2 text-xs font-medium text-mist hover:border-amber hover:text-bone transition-colors"
              >
                {copied ? <Check size={13} /> : <Copy size={13} />}
                {copied ? "Copied" : "Copy bulletin"}
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
