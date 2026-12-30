import { Link } from "react-router-dom";
import { ArrowRight, Radio, ShieldCheck, Users, Waves } from "lucide-react";

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl px-5 sm:px-8 py-10 pb-16">
      <p className="text-xs font-semibold text-amber">About MONJED</p>
      <h1 className="mt-2 font-display text-3xl sm:text-4xl font-bold text-bone">
        Early warning built around people.
      </h1>
      <p className="mt-4 text-mist leading-relaxed">
        MONJED is a public multi-hazard early warning and disaster readiness
        service covering floods, earthquakes, severe storms, extreme heat,
        landslides, and coastal risks. We turn live weather, water, and seismic
        observations into clear warnings in plain language, and when a warning is
        not enough, residents can share local conditions, request emergency
        help, and connect with verified neighborhood volunteers.
      </p>

      <div className="mt-10 grid sm:grid-cols-2 gap-4">
        {[
          {
            icon: Waves,
            t: "Clear, separate hazard warnings",
            d: "Floods, earthquakes, storms, heatwaves, landslides, and coastal risks are tracked independently and explained in plain terms, never hidden behind a single confusing number.",
          },
          {
            icon: Radio,
            t: "Verified community reports",
            d: "Local residents and field teams can report flooded roads, damaged bridges, and blocked routes so responders see real conditions on the ground.",
          },
          {
            icon: Users,
            t: "Local volunteer coordination",
            d: "Neighborhood volunteers register their skills, transport capacity, and coverage area in advance so coordinators can match real help quickly during an emergency.",
          },
          {
            icon: ShieldCheck,
            t: "Alerts designed to reach everyone",
            d: "Warnings are available in English, Arabic, French, and Swahili across web alerts, text messages for basic mobile phones, spoken audio, and off-grid field stations.",
          },
        ].map((item) => (
          <div
            key={item.t}
            className="rounded-xl border border-line bg-panel p-5"
          >
            <item.icon size={20} className="text-amber" strokeWidth={1.85} />
            <h2 className="mt-3 font-display font-bold text-bone">{item.t}</h2>
            <p className="mt-2 text-sm text-slate leading-relaxed">{item.d}</p>
          </div>
        ))}
      </div>

      <p className="mt-10 text-sm text-slate leading-relaxed">
        Want to partner with us, expand monitoring in your district, or report
        an issue?{" "}
        <Link
          to="/contact"
          className="text-amber font-semibold hover:underline inline-flex items-center gap-1"
        >
          Contact our team <ArrowRight size={14} />
        </Link>
      </p>
    </div>
  );
}
