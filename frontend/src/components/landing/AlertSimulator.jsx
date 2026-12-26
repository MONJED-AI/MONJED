import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";

const hazards = ["flood", "earthquake", "fire", "gas"];
const languages = [{ id: "EN", label: "English", speech: "en-US" }, { id: "AR", label: "العربية", speech: "ar" }, { id: "FR", label: "Français", speech: "fr-FR" }, { id: "SW", label: "Kiswahili", speech: "sw-KE" }];
const profiles = [{ id: "standard", label: "Standard" }, { id: "visual", label: "Visually Impaired Audio" }, { id: "hearing", label: "Hearing Impaired Visual" }, { id: "mobility", label: "Mobility Impaired" }];
const messages = {
  flood: { EN: "Flood watch: move to higher ground. Avoid walking or driving through floodwater.", AR: "تنبيه فيضان: انتقل إلى أرض مرتفعة. تجنب عبور مياه الفيضان سيرًا أو بالسيارة.", FR: "Vigilance inondation : rejoignez un terrain élevé. Ne traversez pas les eaux de crue.", SW: "Tahadhari ya mafuriko: nenda sehemu ya juu. Usitembee au kuendesha gari kwenye maji ya mafuriko." },
  earthquake: { EN: "Earthquake alert: Drop, Cover, and Hold On. Stay clear of windows.", AR: "تنبيه زلزال: انخفض واحتمِ وتمسك. ابتعد عن النوافذ.", FR: "Alerte séisme : baissez-vous, abritez-vous et tenez bon. Éloignez-vous des fenêtres.", SW: "Tahadhari ya tetemeko: Inama, Jisitiri na Ushikilie. Kaa mbali na madirisha." },
  fire: { EN: "Fire alert: leave by the nearest safe exit. Do not use elevators.", AR: "تنبيه حريق: اخرج من أقرب مخرج آمن. لا تستخدم المصاعد.", FR: "Alerte incendie : sortez par la sortie sûre la plus proche. N'utilisez pas l'ascenseur.", SW: "Tahadhari ya moto: toka kupitia njia salama iliyo karibu. Usitumie lifti." },
  gas: { EN: "Gas alert: leave the area. Do not use switches or open flames. Call emergency services from outside.", AR: "تنبيه غاز: غادر المنطقة. لا تستخدم المفاتيح أو اللهب. اتصل بالطوارئ من الخارج.", FR: "Alerte gaz : quittez la zone. N'actionnez aucun interrupteur et appelez les secours depuis l'extérieur.", SW: "Tahadhari ya gesi: ondoka eneo hilo. Usitumie swichi au moto. Piga huduma za dharura ukiwa nje." },
};
const labels = { flood: "FLOOD WATCH", earthquake: "EARTHQUAKE ALERT", fire: "FIRE ALERT", gas: "GAS ALERT" };
const makeHex = (seed, count) => Array.from({ length: count }, (_, index) => ((seed * 31 + index * 73 + 41) % 256).toString(16).padStart(2, "0")).join("").toUpperCase();

function Segmented({ title, values, active, onChange, layoutId }) {
  return <fieldset className="min-w-0 border-0 p-0"><legend className="mb-2 font-mono text-[10px] font-bold tracking-[0.14em] text-muted">{title}</legend><div className="flex flex-wrap gap-1 rounded-xl border border-line bg-night p-1">{values.map((item) => { const id = typeof item === "string" ? item : item.id; const label = typeof item === "string" ? item : item.label; return <button key={id} type="button" onClick={() => onChange(id)} aria-pressed={active === id} className={`relative rounded-lg px-2.5 py-2 text-xs transition-colors ${active === id ? "text-bone" : "text-muted hover:text-mist"}`}>{active === id && <motion.span layoutId={layoutId} className="absolute inset-0 rounded-lg bg-raised" transition={{ type: "spring", stiffness: 420, damping: 32 }} />}<span className="relative">{label}</span></button>; })}</div></fieldset>;
}

export default function AlertSimulator() {
  const [hazard, setHazard] = useState("flood");
  const [language, setLanguage] = useState("EN");
  const [profile, setProfile] = useState("standard");
  const [speaking, setSpeaking] = useState(false);
  const selectedLanguage = languages.find((item) => item.id === language) || languages[0];
  const message = messages[hazard][language];
  const packet = useMemo(() => ({ cipher: makeHex(hazards.indexOf(hazard) * 100 + language.charCodeAt(0), 24), hmac: makeHex(hazards.indexOf(hazard) * 41 + profile.length, 16) }), [hazard, language, profile]);

  useEffect(() => () => {
    if (typeof window !== "undefined" && window.speechSynthesis) window.speechSynthesis.cancel();
  }, [hazard, language, profile]);

  const readAlert = () => {
    if (!("speechSynthesis" in window) || !("SpeechSynthesisUtterance" in window)) return;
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
    try { await navigator.clipboard.writeText(text); } catch { /* Clipboard access may be unavailable in preview contexts. */ }
  };

  const preview = profile === "visual" ? `${message} Audio readout is available below.` : profile === "hearing" ? `${labels[hazard]}. ${message}` : profile === "mobility" ? `${message} If movement is limited, shelter in place and signal your location to responders.` : message;
  return (
    <section className="space-y-5 rounded-2xl border border-line bg-panel p-4 sm:p-6" aria-labelledby="alert-simulator-title">
      <header><p className="font-mono text-[10px] tracking-[0.16em] text-amber">INTERACTIVE SIMULATION</p><h2 id="alert-simulator-title" className="mt-2 text-xl font-semibold text-bone">Multi-Hazard &amp; Multilingual Alert Simulator</h2><p className="mt-1 text-sm text-muted">Explore how a deterministic rule template adapts across hazards, languages, and access needs.</p></header>
      <div className="grid gap-4 lg:grid-cols-3"><Segmented title="HAZARD" values={hazards} active={hazard} onChange={setHazard} layoutId="alert-hazard-pill" /><Segmented title="LANGUAGE" values={languages.map((item) => ({ id: item.id, label: `${item.id} · ${item.label}` }))} active={language} onChange={setLanguage} layoutId="alert-language-pill" /><Segmented title="ACCESSIBILITY PROFILE" values={profiles} active={profile} onChange={setProfile} layoutId="alert-profile-pill" /></div>
      <div className="rounded-xl border border-amber/30 bg-amber/5 px-4 py-3"><p className="font-mono text-[10px] font-bold tracking-[0.12em] text-amber">ZERO LLM HALLUCINATION · RULE-ENGINE TEMPLATE</p><p className="mt-1 text-xs text-mist">Fixed safety guidance selected from a hazard and language rule table.</p></div>
      <div className="rounded-xl border border-line bg-raised p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="font-mono text-[10px] tracking-widest text-muted">ALERT PREVIEW · {labels[hazard]}</p><p dir={language === "AR" ? "rtl" : "ltr"} lang={language === "AR" ? "ar" : language === "FR" ? "fr" : language === "SW" ? "sw" : "en"} className="mt-3 max-w-3xl text-base leading-7 text-bone">{preview}</p></div>{profile === "visual" && <button type="button" onClick={readAlert} className="rounded-lg border border-amber/50 px-3 py-2 text-xs font-semibold text-amber hover:bg-amber/10">{speaking ? "Stop audio" : "Play audio readout"}</button>}</div></div>
      {profile !== "visual" && <button type="button" onClick={readAlert} className="rounded-lg border border-line px-3 py-2 text-xs font-semibold text-mist hover:border-amber/50 hover:text-bone">{speaking ? "Stop audio readout" : "Web Speech API audio readout"}</button>}
      <div className="overflow-hidden rounded-xl border border-line bg-[#09111D] font-mono text-[11px]"><div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3"><div><p className="text-amber">ENCRYPTED LORA WIRE-PACKET PREVIEW</p><p className="mt-1 text-[9px] text-muted">DEMO FORMAT · illustrative values</p></div><button type="button" onClick={copyPacket} className="rounded border border-line px-2.5 py-1.5 text-[10px] text-mist hover:text-bone">Copy packet</button></div><div className="space-y-2 overflow-x-auto px-4 py-3 text-mist"><p><span className="text-muted">HEADER</span>  MONJED / SIM / {hazard.toUpperCase()} / {language}</p><p className="break-all"><span className="text-muted">AES-256-CTR CIPHERTEXT</span>  {packet.cipher}</p><p className="break-all"><span className="text-muted">HMAC-SHA256 TAG</span>  {packet.hmac}</p><p><span className="text-muted">LORA AIRTIME</span>  SF7 · 41.2 ms</p></div></div>
    </section>
  );
}
