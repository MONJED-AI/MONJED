import { createContext, useContext, useEffect, useMemo, useState } from "react";

const SITE_LANGUAGES = [
  { code: "en", short: "EN", label: "English", dir: "ltr" },
  { code: "ar", short: "AR", label: "العربية", dir: "rtl" },
  { code: "fr", short: "FR", label: "Français", dir: "ltr" },
  { code: "sw", short: "SW", label: "Kiswahili", dir: "ltr" },
];

const VALID_CODES = new Set(SITE_LANGUAGES.map((l) => l.code));
const STORAGE_KEY = "monjed_lang";

const TRANSLATIONS = {
  en: {
    nav: {
      hazards: "Hazards",
      alertPreview: "Alert preview",
      preparedness: "Preparedness",
      coverage: "Coverage",
      volunteers: "Volunteers",
      map: "Map",
      liveHazardMap: "Live Hazard Map",
      report: "Report",
      trends: "Trends",
      requestHelp: "Request help",
      about: "About",
      contact: "Contact",
      command: "Command",
      skipToMain: "Skip to main content",
      openMenu: "Open menu",
      closeMenu: "Close menu",
      switchLanguage: "Select language",
    },
    auth: {
      signIn: "Sign in",
      signInAs: "Sign in as",
      member: "Member",
      volunteer: "Volunteer",
      staff: "Staff",
      updateProfile: "Update profile",
      activeDevices: "Active devices",
      signOut: "Sign out",
    },
    hero: {
      line1: "Protect every life",
      beforeWord: "before",
      phrases: [
        "the waters rise.",
        "the earth shakes.",
        "the storm arrives.",
        "the heat peaks.",
      ],
      subtitle:
        "Real-time early warning across Africa, turning live weather and seismic signals into clear multilingual alerts and rapid local rescue so families and responders can act in time.",
      primaryCta: "Open Live Hazard Map",
      emergencyCta: "Request Emergency Help",
      loadingMap: "Loading live continental view…",
    },
    map: {
      liveMonitor: "Africa live monitor · 54 countries",
      syncing: "Syncing 54 countries",
      snapshotMonitor: "Regional monitor · Recent snapshot",
      activeSuffix: "active",
      syncedAgo: (s) => `Synced ${s}s ago`,
      liveJustSynced: "Live · Just synced",
      liveAgo: (s) => `Live · ${s}s ago`,
      syncingShort: "Syncing…",
      snapshotShort: "Snapshot",
      all54: "All 54",
      alerts: "Alerts",
      north: "North",
      east: "East",
      west: "West",
      central: "Central",
      southern: "Southern",
      findCountry: "Find country…",
      showAll: (n) => `Show all ${n}`,
      compact: "Compact",
      hideNames: "Hide names",
      showNames: "Show names",
      night: "Night",
      day: "Day",
      reset: "Reset",
      warning: "Warning",
      advisory: "Advisory",
      normal: "Normal",
      flood: "Flood",
      seismic: "Seismic",
      rain24h: "24h rain",
      nearbyTremor: "Nearby tremor",
      recentTremor: "Recent tremor",
      kmAway: "km away",
      allNormal: "All 54 African countries are currently at normal conditions.",
      noMatch: "No matching country found.",
      refreshAria: "Refresh live data",
    },
    ticker: {
      statusLive: (count, quakes) => `${count} nations · ${quakes} tremors (7d)`,
      statusLoading: "Syncing regional feed",
      statusSnapshot: (count) => `${count} nations · Recent snapshot`,
      flood: "Flood",
      seismic: "Seismic",
      pause: "Pause",
      resume: "Resume",
    },
    hazards: {
      heading: "Six hazard tracks, always reported separately.",
      body: "Weather forecasts and seismic bulletins exist everywhere, yet families, schools, hospitals, and municipal offices still lose critical minutes when warnings are vague or collapsed into one confusing number. MONJED evaluates each natural hazard on its own independent scale and translates live conditions into clear, actionable guidance.",
      detail:
        "A river valley can face life-threatening flash floods under calm seismic conditions, while an inland city can experience strong ground shaking on a clear, dry afternoon. Keeping every hazard isolated ensures residents and local responders always see what is happening, why the level changed, and exactly what to do next.",
      pillars: [
        { label: "Separate scales", value: "Never blended together" },
        { label: "Clear guidance", value: "Actionable plain language" },
        { label: "Ground truth", value: "Paired with local reports" },
      ],
      exploreMap: "Explore Live Hazard Map",
      regionalHistory: "Regional history",
      items: [
        {
          name: "River and flash floods",
          scope:
            "Tracks intense short-burst rainfall, multi-day basin accumulation, rising river corridors, and submerged urban crossings on an independent flood risk scale so families can move to higher ground before streets flood.",
          focus: "Monitors rainfall accumulation, rising waterways, and blocked crossings",
        },
        {
          name: "Earthquakes and tremors",
          scope:
            "Monitors regional seismic activity, tremor magnitude, focal depth, and distance to populated corridors completely separately from weather so drop-cover-hold and aftershock instructions remain unmistakable.",
          focus: "Tracks magnitude, corridor proximity, and post-tremor safety watch",
        },
        {
          name: "Severe storms and high winds",
          scope:
            "Watches fast-moving squall lines, damaging wind gusts, and heavy storm bands sweeping across inland valleys, agricultural plains, and port cities, helping households secure roofs and shelter indoors early.",
          focus: "Flags high wind gusts, sudden storm fronts, and downed power hazards",
        },
        {
          name: "Extreme heat advisories",
          scope:
            "Highlights dangerous midday heat spikes and multi-day thermal stress with practical hydration, shade, and cooling check-in guidance tailored for older adults, outdoor workers, and young children.",
          focus: "Guides hydration, cooling shelters, and vulnerable-neighbor checks",
        },
        {
          name: "Landslides and slope instability",
          scope:
            "Flags prolonged rainfall saturation over steep hillsides, highland settlements, and mountain transport routes where soil movement or rockfall can cut off roads and threaten homes below.",
          focus: "Watches saturated hillsides, cracked ground, and mountain highways",
        },
        {
          name: "Coastal risks and storm surge",
          scope:
            "Provides early advisories for low-lying ports, fishing harbors, river deltas, and coastal neighborhoods facing severe onshore winds, rough swells, and sudden shoreline flooding.",
          focus: "Protects harbors, deltas, and low-lying shoreline communities",
        },
      ],
    },
    alertSim: {
      heading: "Clear safety warnings in four languages",
      body: "Preview how MONJED formats official hazard bulletins across different emergencies, languages, and accessibility needs so every household gets instructions they can act on immediately.",
      hazardType: "Hazard type",
      language: "Language",
      accessibility: "Accessibility format",
      howAlertsReach: "How alerts reach communities",
      reach1: "Short text bulletins formatted for basic mobile phones",
      reach2: "Live web map banners with spoken audio and visual captions",
      reach3: "Relayed through off-grid field stations and community notices",
      sampleBulletin: "Sample bulletin",
      severity: "Severity",
      urgency: "Urgency",
      certainty: "Certainty",
      actionWindow: "Action window",
      recommendedSteps: "Recommended immediate steps",
      listen: "Listen to alert",
      stop: "Stop broadcast",
      copy: "Copy bulletin",
      copied: "Copied",
      voiceBroadcast: "Voice broadcast",
    },
    preparedness: {
      heading: "Before a hazard arrives, during response, and throughout recovery",
      subheading:
        "Clear public guidance for families, schools, hospitals, and local emergency teams at every stage of a natural hazard.",
      phases: [
        {
          id: "before",
          label: "Before an event",
          heading: "Prepare with clear, early notice",
          body: "Local monitoring stations and regional observations issue clear advisories well before rivers overflow, severe storms make landfall, or heatwaves peak, giving households, schools, hospitals, and local offices precious time to act calmly.",
          detail:
            "Early preparation prevents last-minute panic. When residents understand which routes stay dry, where emergency shelters open, and how to receive warnings in their own language, entire neighborhoods move to safety far faster.",
          highlights: [
            { label: "Early readiness", value: "City and basin advisories" },
            { label: "Household plan", value: "Contacts, water, and documents" },
            { label: "Alert delivery", value: "Web, voice, and basic SMS" },
          ],
          steps: [
            "Check live hazard levels for your city, coastal district, or river basin on the regional map.",
            "Prepare an essential family kit with clean drinking water, flashlight, medications, and copies of important documents.",
            "Confirm the nearest safe higher ground, community shelter, and family meeting point in advance.",
            "Choose your preferred language and accessibility format so urgent voice or text alerts are easy to follow.",
            "Check in with older neighbors, children, and anyone who may need transport or mobility support if evacuation begins.",
          ],
          link: "/map",
          linkLabel: "Check live regional conditions",
        },
        {
          id: "during",
          label: "During an alert",
          heading: "Stay safe and coordinate help on the ground",
          body: "Plain-language safety instructions reach residents across mobile phones, spoken broadcasts, and web banners while emergency help requests and verified local road reports guide community volunteers directly to people who cannot evacuate alone.",
          detail:
            "Because each hazard is reported independently, families never receive mixed instructions. Whether sheltering indoors from severe winds, taking cover during shaking, or moving away from rising water, every bulletin focuses on immediate life-saving steps.",
          highlights: [
            { label: "Clear focus", value: "Hazard-specific instructions" },
            { label: "Urgent access", value: "Help requests with no sign-in" },
            { label: "Local reach", value: "Verified volunteer coordination" },
          ],
          steps: [
            "Follow official shelter-in-place or evacuation instructions specific to the active hazard warning.",
            "Never walk, swim, or drive through moving floodwater, and stay clear of downed power lines and unstable walls.",
            "Send an emergency help request with your location and any medical or mobility needs, with no account required.",
            "Report flooded roads, blocked bridges, or fallen trees in your neighborhood so responders can reroute safely.",
            "Conserve phone battery and listen to official spoken updates until authorities confirm conditions are safe.",
          ],
          link: "/help",
          linkLabel: "Open emergency assistance",
        },
        {
          id: "after",
          label: "After and recovery",
          heading: "Support recovery and strengthen readiness",
          body: "Verified local ground reports, route-safety confirmations, and regional incident records help communities inspect damage carefully, coordinate relief supplies, and plan stronger protection ahead of the next season.",
          detail:
            "Recovery does not end when the skies clear. Standing water, structural cracks, and aftershocks still carry real risks, so clear post-event updates help families return home safely while giving municipalities reliable records for future resilience.",
          highlights: [
            { label: "Safe return", value: "Official all-clear updates" },
            { label: "Trend insights", value: "Seasonal risk history" },
            { label: "Community strength", value: "Local volunteer network" },
          ],
          steps: [
            "Wait for official all-clear updates before returning to flooded homes, coastal areas, or damaged buildings.",
            "Inspect buildings for structural cracks, gas leaks, or electrical hazards, and avoid contaminated standing water.",
            "Share verified local updates on reopened roads, clinics, and relief points to help neighbors recover.",
            "Review regional hazard trend history to identify recurring flood corridors or seismic patterns near your community.",
            "Join local volunteer networks and update your household emergency kit before the next weather season arrives.",
          ],
          link: "/trends",
          linkLabel: "View regional hazard history",
        },
      ],
    },
    coverage: {
      heading: "Built to keep warning when storms knock out power and phone lines.",
      body: "Severe storms and floods often disrupt local electricity and mobile towers right when communities need updates most. MONJED combines solar-powered regional monitoring stations, continuous weather and seismic observations, and verified local ground reports so timely warnings still reach families and responders.",
      stat1Label: "Field power",
      stat1Value: "Solar-backed",
      stat2Label: "Continuity",
      stat2Value: "Off-grid ready",
      stat3Label: "Monitoring",
      stat3Value: "24/7 active",
      captionLeft: "River basins, coastal plains, and seismic corridors",
      captionRight: "Continuous regional watch",
    },
    assist: {
      helpHeading: "Need emergency help right now?",
      helpBody:
        "Send an emergency help request without creating an account. Share your location, note any medical or mobility needs, and review practical preparedness steps.",
      helpCta: "Request emergency help",
      volHeading: "Help protect your neighborhood.",
      volBody:
        "Register your skills, transport availability, and local area once. Verified volunteers receive clear, private assignments when nearby residents need support.",
      volCta: "Join as a volunteer",
    },
    faq: {
      heading: "How MONJED keeps warnings clear and reliable",
      items: [
        {
          q: "Which natural hazards does MONJED monitor?",
          a: "MONJED tracks floods, earthquakes, severe storms, extreme heat, landslides, and coastal risks. Each hazard is assessed and communicated clearly so residents and local authorities know what is happening and what action to take.",
        },
        {
          q: "How do warnings continue working if mobile networks or power go down?",
          a: "Local monitoring stations run on solar power and stay connected through long-range radio links that do not depend on local electricity or mobile towers. Alerts are also formatted as lightweight text messages so they reach basic phones as well as smartphones.",
        },
        {
          q: "Why are flood, earthquake, and weather warnings never combined into one score?",
          a: "A town can face serious river flooding during calm seismic conditions, or experience an earthquake during dry weather. Keeping each hazard separate prevents confusion and gives families, schools, and responders clear guidance.",
        },
        {
          q: "Do I need an account to check conditions or request emergency help?",
          a: "No. Anyone can request emergency assistance or review preparedness guidance without signing in. Creating a free account lets you save your neighborhood and receive timely alerts in your preferred language.",
        },
        {
          q: "How often are live conditions and hazard levels updated?",
          a: "Weather observations, rainfall accumulation, and regional seismic feeds refresh continuously throughout the day and night. When local field stations or residents report sudden flooding or road closures, updates appear right away.",
        },
        {
          q: "Which languages and accessibility options are supported?",
          a: "MONJED delivers public alerts in English, Arabic, French, and Swahili. Every warning can be played as a natural spoken voice broadcast, read with clear visual captions, or tailored with practical mobility support steps.",
        },
        {
          q: "How are community ground reports and emergency requests verified?",
          a: "Incoming help requests and hazard reports are reviewed by trained operations coordinators and nearby verified volunteers so urgent cases receive rapid assistance while duplicate or inaccurate alerts are filtered out.",
        },
        {
          q: "How can municipalities, schools, or industrial sites work with MONJED?",
          a: "Local governments, factories, campuses, and humanitarian organizations can deploy solar-backed field stations, monitor surrounding risk corridors, and receive direct team alerts by reaching out through our Contact page.",
        },
      ],
    },
    footer: {
      tagline:
        "Public multi-hazard early warning, community ground reporting, and local emergency coordination.",
      bottomLeft: "Separate, clear warnings for every natural hazard.",
      bottomRight: "MONJED · Public Early Warning Service",
      appBottomLeft: "Flood and earthquake scores are never blended.",
      appBottomRight: "MONJED · Early Warning",
    },
  },

  ar: {
    nav: {
      hazards: "المخاطر",
      alertPreview: "معاينة التنبيهات",
      preparedness: "الاستعداد",
      coverage: "التغطية",
      volunteers: "المتطوعون",
      map: "الخريطة",
      liveHazardMap: "خريطة المخاطر الحية",
      report: "بلاغ ميداني",
      trends: "الاتجاهات",
      requestHelp: "طلب مساعدة",
      about: "عن منجد",
      contact: "تواصل معنا",
      command: "الأوامر",
      skipToMain: "الانتقال إلى المحتوى الرئيسي",
      openMenu: "فتح القائمة",
      closeMenu: "إغلاق القائمة",
      switchLanguage: "اختر اللغة",
    },
    auth: {
      signIn: "تسجيل الدخول",
      signInAs: "الدخول كـ",
      member: "مواطن",
      volunteer: "متطوع",
      staff: "فريق التشغيل",
      updateProfile: "تعديل الملف الشخصي",
      activeDevices: "الأجهزة النشطة",
      signOut: "تسجيل الخروج",
    },
    hero: {
      line1: "احمِ كل حياة",
      beforeWord: "قبل أن",
      phrases: [
        "ترتفع المياه.",
        "تهتز الأرض.",
        "تصل العاصفة.",
        "تشتد الحرارة.",
      ],
      subtitle:
        "إنذار مبكر حيّ على امتداد القارة الأفريقية، يحوّل إشارات الطقس والزلازل اللحظية إلى تنبيهات واضحة متعددة اللغات واستجابة إنقاذ فورية تحمي الأسر والمجتمعات في الوقت المناسب.",
      primaryCta: "افتح خريطة المخاطر الحية",
      emergencyCta: "اطلب مساعدة طارئة",
      loadingMap: "جاري تحميل خريطة أفريقيا الحية…",
    },
    map: {
      liveMonitor: "مراقبة أفريقيا الحية · 54 دولة",
      syncing: "جاري مزامنة 54 دولة",
      snapshotMonitor: "المراقبة الإقليمية · أحدث لقطة",
      activeSuffix: "نشط",
      syncedAgo: (s) => `تم التحديث منذ ${s} ث`,
      liveJustSynced: "مباشر · محدّث الآن",
      liveAgo: (s) => `مباشر · منذ ${s} ث`,
      syncingShort: "جاري المزامنة…",
      snapshotShort: "لقطة حديثة",
      all54: "الكل 54",
      alerts: "التنبيهات",
      north: "الشمال",
      east: "الشرق",
      west: "الغرب",
      central: "الوسط",
      southern: "الجنوب",
      findCountry: "ابحث عن دولة…",
      showAll: (n) => `عرض الكل (${n})`,
      compact: "عرض مضغوط",
      hideNames: "إخفاء الأسماء",
      showNames: "إظهار الأسماء",
      night: "ليلي",
      day: "نهاري",
      reset: "إعادة ضبط",
      warning: "تحذير",
      advisory: "تنبيه",
      normal: "طبيعي",
      flood: "فيضان",
      seismic: "زلزال",
      rain24h: "أمطار 24 ساعة",
      nearbyTremor: "هزة قريبة",
      recentTremor: "أحدث هزة",
      kmAway: "كم",
      allNormal: "جميع دول أفريقيا الـ 54 في وضع طبيعي حالياً.",
      noMatch: "لم يتم العثور على دولة مطابقة.",
      refreshAria: "تحديث البيانات الحية",
    },
    ticker: {
      statusLive: (count, quakes) => `${count} دولة · ${quakes} هزة (7 أيام)`,
      statusLoading: "جاري مزامنة البث الإقليمي",
      statusSnapshot: (count) => `${count} دولة · أحدث لقطة`,
      flood: "فيضان",
      seismic: "زلزال",
      pause: "إيقاف",
      resume: "تشغيل",
    },
    hazards: {
      heading: "ستة مسارات للمخاطر، يُبلّغ عن كل منها بشكل مستقل دائماً.",
      body: "توجد توقعات الطقس ونشرات الزلازل في كل مكان، لكن الأسر والمدارس والمستشفيات والبلديات ما زالت تخسر دقائق حاسمة عندما تكون التحذيرات غامضة أو مدمجة في رقم واحد مربك. يقيّم منجد كل خطر طبيعي على مقياسه المستقل ويحوّل البيانات الحية إلى إرشادات عملية واضحة.",
      detail:
        "قد يشهد وادٍ نهري سيولاً خطيرة في وقت تكون فيه الحالة الزلزالية هادئة تماماً، وقد تتعرض مدينة داخلية لهزة أرضية قوية في طقس جاف ومستقر. فصل كل خطر يضمن أن يعرف المواطن وفرق الإنقاذ ما يحدث بالضبط ولماذا تغيّر المستوى وما الخطوة التالية لحماية الأرواح.",
      pillars: [
        { label: "مقاييس مستقلة", value: "لا تُدمج معاً أبداً" },
        { label: "توجيه مباشر", value: "لغة واضحة قابلة للتنفيذ" },
        { label: "واقع ميداني", value: "مرتبطة ببلاغات السكان" },
      ],
      exploreMap: "استكشف خريطة المخاطر الحية",
      regionalHistory: "السجل الإقليمي",
      items: [
        {
          name: "الفيضانات والسيول المفاجئة",
          scope:
            "يتابع الأمطار الغزيرة المفاجئة وتراكم الهطول في أحواض الأنهار وارتفاع منسوب المياه وغمر الطرق والجسور على مقياس فيضانات مستقل لتتمكن الأسر من الانتقال لمناطق مرتفعة مبكراً.",
          focus: "يرصد تراكم الأمطار وارتفاع الأنهار وإغلاق المعابر المنخفضة",
        },
        {
          name: "الزلازل والهزات الأرضية",
          scope:
            "يرصد النشاط الزلزالي الإقليمي وقوة الهزة والعمق البؤري والمسافة من المدن بشكل منفصل تماماً عن الطقس لتبقى تعليمات الاحتماء ومتابعة الهزات الارتدادية واضحة ودقيقة.",
          focus: "يتابع قوة الهزة وقربها الجغرافي وتنبيهات الهزات الارتدادية",
        },
        {
          name: "العواصف الشديدة والرياح العاتية",
          scope:
            "يراقب العواصف المفاجئة وهبات الرياح القوية والأحزمة الرعدية العابرة للوديان والسهول والمدن الساحلية، مما يساعد الأسر على تأمين المنازل والاحتماء بالداخل قبل اشتداد الرياح.",
          focus: "ينبّه لهبات الرياح القوية والجبهات العاصفة ومخاطر الأسلاك الساقطة",
        },
        {
          name: "موجات الحر الشديدة",
          scope:
            "يرصد الارتفاعات الخطيرة في درجات الحرارة وإجهاد الحر الممتد لعدة أيام مع إرشادات عملية للترطيب والاحتماء في الظل والاطمئنان على كبار السن والأطفال والعاملين في الخارج.",
          focus: "يرشد للترطيب وأماكن التبريد ومتابعة الفئات الأكثر عرضة للخطر",
        },
        {
          name: "الانهيارات الأرضية وعدم استقرار المنحدرات",
          scope:
            "يرصد تشبّع التربة بالأمطار المتواصلة فوق السفوح الشديدة والتجمعات الجبلية وطرق النقل المرتفعة حيث قد تقطع الانزلاقات الصخرية الطرق أو تهدد المنازل أسفل المنحدر.",
          focus: "يراقب تشبّع المنحدرات وتشقق التربة وطرق المرتفعات الجبلية",
        },
        {
          name: "المخاطر الساحلية وارتفاع الأمواج",
          scope:
            "يقدّم إرشادات مبكرة للموانئ المنخفضة ومرافئ الصيد ودلتا الأنهار والأحياء الساحلية المعرضة للرياح البحرية القوية وارتفاع الأمواج والغمر الساحلي المفاجئ.",
          focus: "يحمي الموانئ والدلتا والأحياء الساحلية المنخفضة",
        },
      ],
    },
    alertSim: {
      heading: "تحذيرات سلامة واضحة بأربع لغات",
      body: "جرّب كيف يصيغ منجد نشرات المخاطر الرسمية لمختلف حالات الطوارئ واللغات واحتياجات إتاحة الوصول حتى تتلقى كل أسرة تعليمات قابلة للتنفيذ فوراً.",
      hazardType: "نوع الخطر",
      language: "اللغة",
      accessibility: "تنسيق إتاحة الوصول",
      howAlertsReach: "كيف تصل التنبيهات إلى المجتمعات",
      reach1: "رسائل نصية قصيرة مهيأة للهواتف العادية والذكية",
      reach2: "تنبيهات مباشرة على خريطة الويب مع بث صوتي وترجمة مرئية",
      reach3: "تُبث عبر محطات ميدانية تعمل خارج الشبكة وإشعارات محلية",
      sampleBulletin: "نشرة تجريبية",
      severity: "الشدة",
      urgency: "الاستعجال",
      certainty: "اليقين",
      actionWindow: "نافذة التصرف",
      recommendedSteps: "الخطوات الفورية الموصى بها",
      listen: "استمع للتنبيه",
      stop: "إيقاف الصوت",
      copy: "نسخ النشرة",
      copied: "تم النسخ",
      voiceBroadcast: "بث صوتي",
    },
    preparedness: {
      heading: "قبل وصول الخطر، وأثناء الاستجابة، وخلال التعافي",
      subheading:
        "إرشادات عامة واضحة للأسر والمدارس والمستشفيات وفرق الطوارئ المحلية في كل مرحلة من مراحل الخطر الطبيعي.",
      phases: [
        {
          id: "before",
          label: "قبل الحدث",
          heading: "استعد بإشعار مبكر وواضح",
          body: "تصدر المحطات الميدانية والمرصد الإقليمي إرشادات واضحة قبل ارتفاع منسوب الأنهار أو وصول العواصف أو ذروة موجات الحر، لتمنح الأسر والمدارس والمستشفيات والجهات المحلية وقتاً كافياً للاستعداد بهدوء.",
          detail:
            "الاستعداد المبكر يمنع الذعر في اللحظات الأخيرة. عندما يعرف السكان الطرق الآمنة وأقرب مراكز الإيواء وكيفية استلام التنبيهات بلغتهم، ينتقل المجتمع بأكمله إلى الأمان بسرعة أكبر.",
          highlights: [
            { label: "جاهزية مبكرة", value: "إرشادات المدن والأحواض" },
            { label: "خطة الأسرة", value: "مياه وأرقام طوارئ ومستندات" },
            { label: "قنوات التنبيه", value: "ويب وصوت ورسائل نصية" },
          ],
          steps: [
            "تحقق من مستويات المخاطر الحية لمدينتك أو منطقتك الساحلية أو حوض النهر على الخريطة الإقليمية.",
            "جهّز حقيبة طوارئ عائلية تشمل مياه شرب نظيفة ومصباحاً وأدوية ضرورية ونسخاً من المستندات المهمة.",
            "حدّد مسبقاً أقرب منطقة مرتفعة آمنة أو مركز إيواء ونقطة التقاء واضحة لأفراد الأسرة.",
            "اختر لغتك المفضلة وتنسيق إتاحة الوصول لتصلك النشرات الصوتية أو النصية العاجلة بوضوح فوري.",
            "اطمئن على الجيران من كبار السن والأطفال ومن يحتاجون لمساعدة حركية أو وسيلة نقل عند الإخلاء.",
          ],
          link: "/map",
          linkLabel: "تحقق من الحالة الحية",
        },
        {
          id: "during",
          label: "أثناء التنبيه",
          heading: "حافظ على سلامتك ونسّق المساعدة ميدانياً",
          body: "تصل إرشادات السلامة بلغة واضحة عبر الهواتف والبث الصوتي والويب، بينما تساعد طلبات الطوارئ وبلاغات الطرق الموثّقة المتطوعين المحليين في الوصول السريع إلى من لا يستطيعون الإخلاء بمفردهم.",
          detail:
            "لأن كل خطر يُبلّغ عنه بشكل مستقل تماماً، لا تتلقى الأسر تعليمات متضاربة أبداً؛ بل خطوات إنقاذ مباشرة تناسب طبيعة الخطر الحالي سواء كان فيضاناً أو زلزالاً أو عاصفة.",
          highlights: [
            { label: "تركيز واضح", value: "تعليمات خاصة بكل خطر" },
            { label: "وصول عاجل", value: "طلب مساعدة بدون حساب" },
            { label: "تنسيق محلي", value: "استجابة متطوعين معتمدين" },
          ],
          steps: [
            "اتبع تعليمات الاحتماء الداخلي أو الإخلاء الرسمية المخصصة لنوع التحذير النشط.",
            "تجنب تماماً المشي أو القيادة عبر مياه السيول الجارية، وابتعد عن أسلاك الكهرباء الساقطة والجدران غير الآمنة.",
            "أرسل طلب مساعدة طارئة يتضمن موقعك وأي احتياجات طبية أو حركية فوراً وبدون إنشاء حساب.",
            "أبلغ عن الطرق المغمورة أو الجسور المغلقة أو الأشجار الساقطة لمساعدة فرق الإنقاذ في اختيار مسارات آمنة.",
            "حافظ على شحن الهاتف وتابع التحديثات الصوتية الرسمية حتى إعلان زوال الخطر.",
          ],
          link: "/help",
          linkLabel: "افتح طلب المساعدة الطارئة",
        },
        {
          id: "after",
          label: "بعد الحدث والتعافي",
          heading: "ادعم التعافي وعزّز الجاهزية القادمة",
          body: "تساعد البلاغات الميدانية الموثّقة وتأكيدات سلامة الطرق وسجلات الحوادث الإقليمية المجتمعات في فحص الأضرار بدقة وتنسيق الإغاثة وبناء استعداد أقوى للموسم التالي.",
          detail:
            "لا ينتهي الحذر بمجرد هدوء الطقس؛ فالمياه الراكدة والتشققات والهزات الارتدادية تظل تشكّل خطراً حقيقياً. التحديثات الواضحة بعد الحدث تضمن عودة آمنة للأسر وبيانات دقيقة للبلديات.",
          highlights: [
            { label: "عودة آمنة", value: "تحديثات رسمية لانتهاء الخطر" },
            { label: "تحليل السجل", value: "تتبع الأنماط الموسمية" },
            { label: "قوة المجتمع", value: "شبكة متطوعين محليين" },
          ],
          steps: [
            "انتظر التحديثات الرسمية بانتهاء الخطر قبل العودة إلى المنازل المتضررة أو المناطق المنخفضة.",
            "افحص المباني للتأكد من عدم وجود تشققات إنشائية أو تسرب غاز أو مخاطر كهربائية وتجنب المياه الراكدة.",
            "شارك التحديثات الموثّقة حول الطرق المفتوحة والمراكز الصحية ونقاط الدعم لمساعدة جيرانك.",
            "راجع سجل الاتجاهات الإقليمية لمتابعة ممرات الفيضانات والأنماط الزلزالية المتكررة في منطقتك.",
            "انضم إلى شبكات المتطوعين المحليين وجدّد حقيبة الطوارئ العائلية قبل حلول الموسم القادم.",
          ],
          link: "/trends",
          linkLabel: "عرض السجل الإقليمي للمخاطر",
        },
      ],
    },
    coverage: {
      heading: "مصمّم للاستمرار في الإنذار حتى عند انقطاع الكهرباء وشبكات الاتصال.",
      body: "غالباً ما تعطل العواصف والفيضانات الكهرباء وأبراج الاتصالات في اللحظة التي يحتاج فيها الناس للتحديثات أكثر من أي وقت. يجمع منجد بين محطات مراقبة تعمل بالطاقة الشمسية ورصد مستمر للطقس والزلازل وبلاغات ميدانية موثّقة لتصل التحذيرات في وقتها.",
      stat1Label: "الطاقة الميدانية",
      stat1Value: "طاقة شمسية",
      stat2Label: "الاستمرارية",
      stat2Value: "يعمل بدون شبكة",
      stat3Label: "المراقبة",
      stat3Value: "نشط 24/7",
      captionLeft: "أحواض الأنهار والسهول الساحلية والممرات الزلزالية",
      captionRight: "مراقبة إقليمية متواصلة",
    },
    assist: {
      helpHeading: "هل تحتاج إلى مساعدة طارئة الآن؟",
      helpBody:
        "أرسل طلب مساعدة طارئة فوراً بدون إنشاء حساب. شارك موقعك، واذكر أي احتياجات طبية أو حركية، وراجع خطوات الأمان العملية.",
      helpCta: "اطلب مساعدة طارئة",
      volHeading: "ساهم في حماية منطقتك.",
      volBody:
        "سجّل مهاراتك ووسيلة النقل المتاحة ومنطقتك مرة واحدة. يتلقى المتطوعون المعتمدون مهام واضحة وآمنة عندما يحتاج السكان القريبون للدعم.",
      volCta: "انضم كمتطوع",
    },
    faq: {
      heading: "كيف يحافظ منجد على وضوح وموثوقية التحذيرات",
      items: [
        {
          q: "ما المخاطر الطبيعية التي يراقبها منجد؟",
          a: "يراقب منجد الفيضانات والزلازل والعواصف الشديدة وموجات الحر والانهيارات الأرضية والمخاطر الساحلية. يُقيّم كل خطر ويُعرض بوضوح ليعرف السكان والسلطات المحلية ما يحدث وما يجب فعله.",
        },
        {
          q: "كيف تستمر التحذيرات في العمل عند انقطاع الكهرباء أو شبكات المحمول؟",
          a: "تعمل محطات المراقبة الميدانية بالطاقة الشمسية وتتواصل عبر روابط لاسلكية بعيدة المدى لا تعتمد على الكهرباء أو أبراج الاتصالات. كما تُصاغ التنبيهات كرسائل نصية خفيفة تصل للهواتف البسيطة والذكية.",
        },
        {
          q: "لماذا لا يتم دمج تحذيرات الفيضانات والزلازل في رقم واحد؟",
          a: "قد تشهد مدينة فيضاناً شديداً دون أي نشاط زلزالي، أو تتعرض لزلزال في طقس جاف. إبقاء كل خطر منفصلاً يمنع الالتباس ويمنح الأسر والمدارس وفرق الإنقاذ توجيهات دقيقة.",
        },
        {
          q: "هل أحتاج إلى حساب للتحقق من الحالة أو طلب مساعدة طارئة؟",
          a: "لا. يمكن لأي شخص طلب مساعدة طارئة أو مراجعة إرشادات الاستعداد بدون تسجيل دخول. وإنشاء حساب مجاني يتيح لك حفظ منطقتك وتلقي التنبيهات بلغتك المفضلة.",
        },
        {
          q: "كم مرة يتم تحديث الحالة الحية ومستويات المخاطر؟",
          a: "تتحدث بيانات الطقس وتراكم الأمطار والنشاط الزلزالي الإقليمي بشكل مستمر على مدار الساعة. وعند وصول بلاغات من المحطات الميدانية أو السكان حول سيول أو طرق مغلقة تظهر التحديثات فوراً.",
        },
        {
          q: "ما اللغات وخيارات إتاحة الوصول المدعومة؟",
          a: "يقدّم منجد التنبيهات العامة بالعربية والإنجليزية والفرنسية والسواحلية. ويمكن الاستماع لكل تحذير بصوت بشري طبيعي واضح أو قراءته بترجمة مرئية واضحة مع خطوات مخصصة لدعم الحركة.",
        },
        {
          q: "كيف يتم التحقق من البلاغات الميدانية وطلبات المساعدة؟",
          a: "يراجع منسقو العمليات والمتطوعون المعتمدون البلاغات وطلبات الطوارئ الواردة لضمان توجيه الدعم السريع للحالات الحرجة واستبعاد البلاغات المكررة أو غير الدقيقة.",
        },
        {
          q: "كيف يمكن للبلديات أو المصانع أو المدارس التعاون مع منجد؟",
          a: "يمكن للجهات الحكومية والمصانع والمدارس والمنظمات الإنسانية تركيب محطات رصد تعمل بالطاقة الشمسية ومراقبة المناطق المحيطة وتلقي تنبيهات مباشرة لفرقها عبر التواصل معنا من صفحة تواصل معنا.",
        },
      ],
    },
    footer: {
      tagline:
        "نظام عام للإنذار المبكر متعدد المخاطر، والإبلاغ المجتمعي الميداني، وتنسيق الطوارئ المحلي.",
      bottomLeft: "تحذيرات منفصلة وواضحة لكل خطر طبيعي.",
      bottomRight: "منجد · خدمة الإنذار المبكر العامة",
      appBottomLeft: "درجات الفيضانات والزلازل لا تُدمج معاً أبداً.",
      appBottomRight: "منجد · الإنذار المبكر",
    },
  },

  fr: {
    nav: {
      hazards: "Risques",
      alertPreview: "Aperçu des alertes",
      preparedness: "Préparation",
      coverage: "Couverture",
      volunteers: "Volontaires",
      map: "Carte",
      liveHazardMap: "Carte des risques en direct",
      report: "Signaler",
      trends: "Tendances",
      requestHelp: "Demander de l'aide",
      about: "À propos",
      contact: "Contact",
      command: "Commandes",
      skipToMain: "Aller au contenu principal",
      openMenu: "Ouvrir le menu",
      closeMenu: "Fermer le menu",
      switchLanguage: "Choisir la langue",
    },
    auth: {
      signIn: "Connexion",
      signInAs: "Se connecter comme",
      member: "Citoyen",
      volunteer: "Volontaire",
      staff: "Équipe",
      updateProfile: "Modifier le profil",
      activeDevices: "Appareils actifs",
      signOut: "Déconnexion",
    },
    hero: {
      line1: "Protéger chaque vie",
      beforeWord: "avant que",
      phrases: [
        "les eaux montent.",
        "la terre tremble.",
        "la tempête frappe.",
        "la chaleur culmine.",
      ],
      subtitle:
        "Alerte précoce en direct à travers toute l'Afrique, transformant les signaux météo et sismiques en alertes multilingues claires et secours rapides pour protéger chaque famille à temps.",
      primaryCta: "Ouvrir la carte en direct",
      emergencyCta: "Demander une aide d'urgence",
      loadingMap: "Chargement de la carte continentale…",
    },
    map: {
      liveMonitor: "Suivi Afrique en direct · 54 pays",
      syncing: "Synchronisation de 54 pays",
      snapshotMonitor: "Suivi régional · Aperçu récent",
      activeSuffix: "actifs",
      syncedAgo: (s) => `Mis à jour il y a ${s}s`,
      liveJustSynced: "En direct · À jour",
      liveAgo: (s) => `En direct · il y a ${s}s`,
      syncingShort: "Synchronisation…",
      snapshotShort: "Aperçu",
      all54: "Tous (54)",
      alerts: "Alertes",
      north: "Nord",
      east: "Est",
      west: "Ouest",
      central: "Centre",
      southern: "Sud",
      findCountry: "Rechercher un pays…",
      showAll: (n) => `Afficher les ${n}`,
      compact: "Compact",
      hideNames: "Masquer noms",
      showNames: "Afficher noms",
      night: "Nuit",
      day: "Jour",
      reset: "Réinitialiser",
      warning: "Alerte",
      advisory: "Vigilance",
      normal: "Normal",
      flood: "Crue",
      seismic: "Séisme",
      rain24h: "Pluie 24h",
      nearbyTremor: "Secousse proche",
      recentTremor: "Secousse récente",
      kmAway: "km",
      allNormal: "Les 54 pays africains sont actuellement en situation normale.",
      noMatch: "Aucun pays correspondant.",
      refreshAria: "Actualiser les données en direct",
    },
    ticker: {
      statusLive: (count, quakes) => `${count} pays · ${quakes} séismes (7j)`,
      statusLoading: "Synchronisation du flux régional",
      statusSnapshot: (count) => `${count} pays · Aperçu récent`,
      flood: "Crue",
      seismic: "Séisme",
      pause: "Pause",
      resume: "Reprendre",
    },
    hazards: {
      heading: "Six suivis de risques, toujours signalés séparément.",
      body: "Les bulletins météo et sismiques existent partout, mais les familles, écoles, hôpitaux et municipalités perdent des minutes précieuses lorsque les alertes sont floues ou fusionnées en un seul indice. MONJED évalue chaque risque sur sa propre échelle en langage clair.",
      detail:
        "Une vallée peut subir une crue éclair sans activité sismique, ou une ville ressentir une secousse par temps sec. Séparer chaque suivi garantit des consignes précises pour les habitants et les secours.",
      pillars: [
        { label: "Échelles dédiées", value: "Jamais fusionnées" },
        { label: "Consignes claires", value: "Actions immédiates" },
        { label: "Terrain vérifié", value: "Couplé aux signalements" },
      ],
      exploreMap: "Explorer la carte en direct",
      regionalHistory: "Historique régional",
      items: [
        {
          name: "Crues fluviales et éclairs",
          scope:
            "Suit les pluies intenses, le cumul sur plusieurs jours, la montée des cours d'eau et les axes submergés sur une échelle dédiée pour permettre une mise à l'abri précoce.",
          focus: "Surveille les cumuls de pluie, rivières et routes submergées",
        },
        {
          name: "Séismes et secousses",
          scope:
            "Surveille l'activité sismique régionale, la magnitude, la profondeur et la distance aux zones habitées indépendamment de la météo pour des consignes sans ambiguïté.",
          focus: "Suit magnitude, distance aux villes et vigilance répliques",
        },
        {
          name: "Tempêtes violentes et vents forts",
          scope:
            "Observe les grains soudains, rafales destructrices et fronts orageux sur les vallées intérieures et ports côtiers afin d'abriter foyers et équipements à temps.",
          focus: "Signale rafales violentes, fronts orageux et chutes de câbles",
        },
        {
          name: "Avis de chaleur extrême",
          scope:
            "Signale les pics thermiques dangereux et épisodes de stress thermique prolongés avec des conseils pratiques d'hydratation et de protection des personnes fragiles.",
          focus: "Guide l'hydratation, les zones fraîches et le suivi des aînés",
        },
        {
          name: "Glissements de terrain",
          scope:
            "Repère la saturation prolongée des sols sur les pentes abruptes, villages d'altitude et routes de montagne menacés par les éboulements.",
          focus: "Observe pentes saturées, sols fissurés et axes montagneux",
        },
        {
          name: "Risques côtiers et submersions",
          scope:
            "Émet des avis précoces pour les ports bas, deltas et quartiers littoraux exposés aux fortes houles, vents marins et montées soudaines des eaux.",
          focus: "Protège ports, deltas et quartiers côtiers vulnérables",
        },
      ],
    },
    alertSim: {
      heading: "Des alertes de sécurité claires en quatre langues",
      body: "Découvrez comment MONJED formule les bulletins officiels selon l'urgence, la langue et les besoins d'accessibilité afin que chaque foyer puisse agir immédiatement.",
      hazardType: "Type de risque",
      language: "Langue",
      accessibility: "Format d'accessibilité",
      howAlertsReach: "Comment les alertes atteignent les communautés",
      reach1: "Bulletins texte courts adaptés aux téléphones basiques",
      reach2: "Bannières web en direct avec audio parlé et sous-titres visuels",
      reach3: "Relayés via stations autonomes hors réseau et avis locaux",
      sampleBulletin: "Exemple de bulletin",
      severity: "Gravité",
      urgency: "Urgence",
      certainty: "Certitude",
      actionWindow: "Fenêtre d'action",
      recommendedSteps: "Gestes immédiats recommandés",
      listen: "Écouter l'alerte",
      stop: "Arrêter l'audio",
      copy: "Copier le bulletin",
      copied: "Copié",
      voiceBroadcast: "Diffusion vocale",
    },
    preparedness: {
      heading: "Avant l'événement, pendant l'intervention et durant le rétablissement",
      subheading:
        "Des conseils publics clairs pour les familles, écoles, hôpitaux et équipes locales à chaque étape d'un aléa naturel.",
      phases: [
        {
          id: "before",
          label: "Avant l'événement",
          heading: "Se préparer avec un préavis clair",
          body: "Les stations locales et observations régionales diffusent des avis bien avant la montée des eaux, l'arrivée des tempêtes ou les pics de chaleur pour laisser le temps d'agir sereinement.",
          detail:
            "Une préparation précoce évite la panique de dernière minute. Connaître les itinéraires sûrs, les abris proches et recevoir les bulletins dans sa langue permet à tout un quartier de se mettre à l'abri plus vite.",
          highlights: [
            { label: "Préavis utile", value: "Avis par ville et bassin" },
            { label: "Kit familial", value: "Eau, contacts et papiers" },
            { label: "Diffusion", value: "Web, audio et SMS légers" },
          ],
          steps: [
            "Consultez les niveaux de risque en direct pour votre ville ou bassin fluvial sur la carte régionale.",
            "Préparez un kit essentiel contenant eau potable, lampe, médicaments et copies des documents importants.",
            "Repérez à l'avance le point haut sûr, l'abri communautaire et le point de rendez-vous familial.",
            "Choisissez votre langue et votre format d'accessibilité pour recevoir les bulletins urgents sans délai.",
            "Prenez des nouvelles des voisins âgés ou à mobilité réduite pouvant avoir besoin d'aide pour évacuer.",
          ],
          link: "/map",
          linkLabel: "Consulter les conditions en direct",
        },
        {
          id: "during",
          label: "Pendant une alerte",
          heading: "Rester en sécurité et coordonner les secours",
          body: "Des consignes claires parviennent sur téléphone, audio parlé et web tandis que les demandes d'aide et signalements routiers guident les volontaires vers les personnes vulnérables.",
          detail:
            "Chaque aléa étant signalé séparément, les familles reçoivent des gestes immédiats précis adaptés au danger réel, sans confusion entre météo et activité sismique.",
          highlights: [
            { label: "Clarté totale", value: "Consignes par type de risque" },
            { label: "Accès direct", value: "Aide d'urgence sans compte" },
            { label: "Entraide", value: "Volontaires locaux vérifiés" },
          ],
          steps: [
            "Suivez les consignes officielles d'abri ou d'évacuation propres à l'alerte active.",
            "Ne marchez pas et ne conduisez jamais dans les eaux de crue ; éloignez-vous des câbles tombés.",
            "Envoyez une demande d'aide d'urgence avec votre position et tout besoin médical sans créer de compte.",
            "Signalez les routes inondées, ponts bloqués ou arbres tombés pour aider les secours à circuler.",
            "Économisez la batterie de votre téléphone et suivez les annonces officielles jusqu'à la levée d'alerte.",
          ],
          link: "/help",
          linkLabel: "Ouvrir l'aide d'urgence",
        },
        {
          id: "after",
          label: "Après et rétablissement",
          heading: "Soutenir le rétablissement et renforcer la préparation",
          body: "Les rapports vérifiés, confirmations de routes sûres et historiques d'incidents aident les communautés à évaluer les dégâts et mieux se préparer pour la saison suivante.",
          detail:
            "Les risques persistent après le passage de la tempête ou du séisme : eaux stagnantes, fissures et répliques exigent des mises à jour fiables avant tout retour.",
          highlights: [
            { label: "Retour sûr", value: "Levée officielle d'alerte" },
            { label: "Historique", value: "Tendances saisonnières" },
            { label: "Résilience", value: "Réseau local de volontaires" },
          ],
          steps: [
            "Attendez la levée officielle d'alerte avant de retourner dans un bâtiment touché ou inondé.",
            "Vérifiez l'absence de fissures structurelles, fuites de gaz ou dangers électriques et évitez l'eau stagnante.",
            "Partagez des informations vérifiées sur les axes rouverts et points d'aide pour soutenir le quartier.",
            "Consultez l'historique régional pour repérer les zones récurrentes de crue ou de secousses.",
            "Rejoignez les réseaux de volontaires locaux et renouvelez votre kit d'urgence avant la saison suivante.",
          ],
          link: "/trends",
          linkLabel: "Voir l'historique régional",
        },
      ],
    },
    coverage: {
      heading: "Conçu pour alerter même lorsque l'électricité et les réseaux tombent.",
      body: "Les tempêtes et inondations coupent souvent l'électricité et les antennes mobiles au moment critique. MONJED combine des stations solaires autonomes, un suivi météo et sismique continu et des rapports de terrain vérifiés.",
      stat1Label: "Énergie terrain",
      stat1Value: "Solaire autonome",
      stat2Label: "Continuité",
      stat2Value: "Hors réseau",
      stat3Label: "Surveillance",
      stat3Value: "Active 24/7",
      captionLeft: "Bassins fluviaux, plaines côtières et corridors sismiques",
      captionRight: "Veille régionale continue",
    },
    assist: {
      helpHeading: "Besoin d'une aide d'urgence maintenant ?",
      helpBody:
        "Envoyez une demande d'aide sans créer de compte. Partagez votre position, indiquez tout besoin médical ou de mobilité et consultez les gestes utiles.",
      helpCta: "Demander une aide d'urgence",
      volHeading: "Aidez à protéger votre quartier.",
      volBody:
        "Enregistrez une seule fois vos compétences, votre moyen de transport et votre secteur. Les volontaires vérifiés reçoivent des missions claires lorsque des habitants ont besoin d'aide.",
      volCta: "Devenir volontaire",
    },
    faq: {
      heading: "Comment MONJED garde des alertes claires et fiables",
      items: [
        {
          q: "Quels risques naturels MONJED surveille-t-il ?",
          a: "MONJED suit les inondations, séismes, tempêtes violentes, chaleurs extrêmes, glissements de terrain et risques côtiers, chacun évalué séparément avec des consignes claires.",
        },
        {
          q: "Comment les alertes fonctionnent-elles en cas de coupure réseau ou électrique ?",
          a: "Les stations locales fonctionnent à l'énergie solaire et communiquent par radio longue portée indépendante du réseau mobile. Les alertes sont aussi envoyées en texte léger.",
        },
        {
          q: "Pourquoi ne pas fusionner inondations et séismes en un seul score ?",
          a: "Une ville peut subir une crue grave sans activité sismique, ou un séisme par temps sec. Séparer chaque risque évite toute confusion et donne des consignes précises.",
        },
        {
          q: "Faut-il un compte pour demander de l'aide ou voir les conseils ?",
          a: "Non. Chacun peut envoyer une demande d'urgence sans connexion. Un compte gratuit permet de sauvegarder votre zone et votre langue d'alerte.",
        },
        {
          q: "À quelle fréquence les conditions et niveaux de risque sont-ils actualisés ?",
          a: "Les relevés météo, précipitations et flux sismiques régionaux s'actualisent en continu jour et nuit, complétés immédiatement par les signalements de terrain vérifiés.",
        },
        {
          q: "Quelles langues et options d'accessibilité sont proposées ?",
          a: "MONJED diffuse les alertes en français, anglais, arabe et swahili, avec diffusion vocale naturelle, sous-titres visuels clairs et consignes adaptées à la mobilité.",
        },
        {
          q: "Comment les signalements locaux et demandes d'aide sont-ils vérifiés ?",
          a: "Les coordinateurs et volontaires vérifiés examinent les demandes urgentes afin d'orienter rapidement les secours tout en écartant les doublons ou fausses alertes.",
        },
        {
          q: "Comment les municipalités, écoles ou sites industriels peuvent-ils collaborer avec MONJED ?",
          a: "Les collectivités, entreprises industrielles et organisations locales peuvent déployer des stations solaires et recevoir des alertes dédiées via notre page Contact.",
        },
      ],
    },
    footer: {
      tagline:
        "Alerte précoce publique multirisque, signalement communautaire et coordination locale des secours.",
      bottomLeft: "Des alertes distinctes et claires pour chaque risque naturel.",
      bottomRight: "MONJED · Service public d'alerte précoce",
      appBottomLeft: "Les scores de crue et de séisme ne sont jamais mélangés.",
      appBottomRight: "MONJED · Alerte précoce",
    },
  },

  sw: {
    nav: {
      hazards: "Hatari",
      alertPreview: "Mfano wa tahadhari",
      preparedness: "Maandalizi",
      coverage: "Mtandao",
      volunteers: "Wajitoleaji",
      map: "Ramani",
      liveHazardMap: "Ramani ya Hatari Moja kwa Moja",
      report: "Ripoti",
      trends: "Mwenendo",
      requestHelp: "Omba msaada",
      about: "Kuhusu",
      contact: "Wasiliana",
      command: "Amri",
      skipToMain: "Ruka hadi maudhui makuu",
      openMenu: "Fungua menyu",
      closeMenu: "Funga menyu",
      switchLanguage: "Chagua lugha",
    },
    auth: {
      signIn: "Ingia",
      signInAs: "Ingia kama",
      member: "Mwananchi",
      volunteer: "Mjitoleaji",
      staff: "Msimamizi",
      updateProfile: "Hariri wasifu",
      activeDevices: "Vifaa vilivyoingia",
      signOut: "Toka",
    },
    hero: {
      line1: "Linda kila uhai",
      beforeWord: "kabla",
      phrases: [
        "maji hayajapanda.",
        "ardhi haijatikisika.",
        "dhoruba haijafika.",
        "joto halijazidi.",
      ],
      subtitle:
        "Tahadhari ya mapema moja kwa moja barani Afrika, ikibadilisha ishara za hali ya hewa na mitetemeko kuwa maonyo wazi ya lugha nyingi na uokoaji wa haraka kulinda familia kwa wakati.",
      primaryCta: "Fungua Ramani ya Hatari",
      emergencyCta: "Omba Msaada wa Dharura",
      loadingMap: "Inapakia ramani ya Afrika…",
    },
    map: {
      liveMonitor: "Ufuatiliaji wa Afrika · Nchi 54",
      syncing: "Inasawazisha nchi 54",
      snapshotMonitor: "Ufuatiliaji wa kikanda · Hali ya karibuni",
      activeSuffix: "hai",
      syncedAgo: (s) => `Imesasishwa ${s}s zilizopita`,
      liveJustSynced: "Moja kwa moja · Sasa hivi",
      liveAgo: (s) => `Moja kwa moja · ${s}s`,
      syncingShort: "Inasawazisha…",
      snapshotShort: "Hali ya karibuni",
      all54: "Zote 54",
      alerts: "Tahadhari",
      north: "Kaskazini",
      east: "Mashariki",
      west: "Magharibi",
      central: "Kati",
      southern: "Kusini",
      findCountry: "Tafuta nchi…",
      showAll: (n) => `Onyesha zote ${n}`,
      compact: "Fupisha",
      hideNames: "Ficha majina",
      showNames: "Onyesha majina",
      night: "Usiku",
      day: "Mchana",
      reset: "Rudisha",
      warning: "Onyo",
      advisory: "Tahadhari",
      normal: "Kawaida",
      flood: "Mafuriko",
      seismic: "Tetemeko",
      rain24h: "Mvua saa 24",
      nearbyTremor: "Mtikisiko karibu",
      recentTremor: "Mtikisiko wa karibuni",
      kmAway: "km",
      allNormal: "Nchi zote 54 za Afrika ziko katika hali ya kawaida sasa.",
      noMatch: "Hakuna nchi iliyopatikana.",
      refreshAria: "Sasisha taarifa moja kwa moja",
    },
    ticker: {
      statusLive: (count, quakes) => `Nchi ${count} · Mitikisiko ${quakes} (siku 7)`,
      statusLoading: "Inasawazisha taarifa za kikanda",
      statusSnapshot: (count) => `Nchi ${count} · Hali ya karibuni`,
      flood: "Mafuriko",
      seismic: "Tetemeko",
      pause: "Simamisha",
      resume: "Endelea",
    },
    hazards: {
      heading: "Njia sita za hatari, zikiripotiwa tofauti kila wakati.",
      body: "Utabiri wa hali ya hewa na taarifa za mitetemeko zipo kila mahali, lakini familia, shule, hospitali, na ofisi za mitaa hupoteza dakika muhimu maonyo yanapochanganywa katika namba moja. MONJED hupima kila hatari kwenye kipimo chake kipekee kwa lugha rahisi.",
      detail:
        "Bonde la mto linaweza kukumbwa na mafuriko ya ghafla bila tetemeko, au mji ukahisi mtikisiko siku kavu. Kutenganisha kila hatari kunahakikisha wakazi na waokoaji wanajua hasa hatua ya kuchukua.",
      pillars: [
        { label: "Vipimo tofauti", value: "Havichanganywi kamwe" },
        { label: "Maelekezo wazi", value: "Hatua za haraka" },
        { label: "Uhalisia wa eneo", value: "Ripoti za jamii" },
      ],
      exploreMap: "Chunguza Ramani ya Hatari",
      regionalHistory: "Historia ya kikanda",
      items: [
        {
          name: "Mafuriko ya mito na ghafla",
          scope:
            "Hufuatilia mvua kubwa za ghafla, mkusanyiko wa mvua katika mabonde, kupanda kwa maji ya mito, na barabara zilizofurika ili familia zihamie sehemu za juu mapema.",
          focus: "Hufuatilia mvua, kupanda kwa mito, na vivuko vilivyofungwa",
        },
        {
          name: "Matetemeko na mitikisiko",
          scope:
            "Hufuatilia mitikisiko ya ardhi, ukubwa wa tetemeko, kina chake, na umbali kutoka miji kipekee bila kuchanganya na hali ya hewa ili maelekezo ya kujikinga yabaki wazi.",
          focus: "Hupima ukubwa, umbali wa miji, na tahadhari za mitikisiko",
        },
        {
          name: "Dhoruba kali na upepo mkali",
          scope:
            "Hufuatilia dhoruba za ghafla, upepo mkali, na mikanda ya mvua kali inayopita katika mabonde na miji ya pwani kusaidia kaya kujihifadhi ndani mapema.",
          focus: "Huashiria upepo mkali, dhoruba za ghafla, na nyaya zilizoanguka",
        },
        {
          name: "Tahadhari za joto kali",
          scope:
            "Huonyesha viwango hatari vya joto la mchana na joto linalodumu siku kadhaa pamoja na ushauri wa maji, kivuli, na kuwajali wazee, watoto, na wafanyakazi wa nje.",
          focus: "Huongoza unywaji maji, kivuli, na ufuatiliaji wa wazee",
        },
        {
          name: "Maporomoko ya ardhi",
          scope:
            "Huashiria unyevu mwingi wa mvua kwenye miteremko mikali, makazi ya milimani, na barabara za miinuko ambapo udongo unaweza kuteleza na kufunga njia.",
          focus: "Hufuatilia miteremko yenye unyevu, nyufa, na barabara za milimani",
        },
        {
          name: "Hatari za pwani na mawimbi",
          scope:
            "Hutoa taarifa za mapema kwa bandari za chini, fukwe za uvuvi, na makazi ya pwani yanayokabiliwa na upepo wa bahari, mawimbi makubwa, na mafuriko ya pwani.",
          focus: "Hulinda bandari, fukwe, na makazi ya pwani ya chini",
        },
      ],
    },
    alertSim: {
      heading: "Maonyo wazi ya usalama kwa lugha nne",
      body: "Tazama jinsi MONJED inavyopanga taarifa rasmi za hatari kwa dharura tofauti, lugha nne, na mahitaji ya upatikanaji ili kila kaya ichukue hatua mara moja.",
      hazardType: "Aina ya hatari",
      language: "Lugha",
      accessibility: "Muundo wa upatikanaji",
      howAlertsReach: "Jinsi tahadhari zinavyofikia jamii",
      reach1: "Ujumbe mfupi wa maandishi unaofaa hata simu za kawaida",
      reach2: "Mabango ya ramani yenye sauti halisi na manukuu ya kuona",
      reach3: "Husambazwa kupitia vituo vya nishati ya jua na taarifa za mtaa",
      sampleBulletin: "Mfano wa taarifa",
      severity: "Ukali",
      urgency: "Haraka",
      certainty: "Uhakika",
      actionWindow: "Muda wa hatua",
      recommendedSteps: "Hatua za haraka zinazopendekezwa",
      listen: "Sikiliza tahadhari",
      stop: "Simamisha sauti",
      copy: "Nakili taarifa",
      copied: "Imenakiliwa",
      voiceBroadcast: "Matangazo ya sauti",
    },
    preparedness: {
      heading: "Kabla ya hatari kufika, wakati wa uokoaji, na baada ya tukio",
      subheading:
        "Mwongozo wazi wa umma kwa familia, shule, hospitali, na timu za dharura katika kila hatua ya hatari ya asili.",
      phases: [
        {
          id: "before",
          label: "Kabla ya tukio",
          heading: "Jiandae kwa taarifa ya mapema na wazi",
          body: "Vituo vya ufuatiliaji hutoa tahadhari mapema kabla mito haijafurika, dhoruba kufika, au joto kupanda ili familia, shule, na ofisi zipate muda wa kujiandaa kwa utulivu.",
          detail:
            "Maandalizi ya mapema huzuia hofu ya dakika za mwisho. Wakazi wanapojua njia salama, makazi ya dharura, na kupokea taarifa kwa lugha yao, mtaa mzima huhamia salama haraka zaidi.",
          highlights: [
            { label: "Taarifa mapema", value: "Miongozo ya miji na mabonde" },
            { label: "Mfuko wa dharura", value: "Maji, mawasiliano, nyaraka" },
            { label: "Usambazaji", value: "Wavuti, sauti, na SMS" },
          ],
          steps: [
            "Angalia viwango vya hatari moja kwa moja kwa mji wako au bonde la mto kwenye ramani.",
            "Andaa mfuko wa dharura wenye maji safi, tochi, dawa muhimu, na nakala za nyaraka za familia.",
            "Tambua mapema sehemu ya juu iliyo salama, kituo cha hifadhi, na mahali pa kukutana familia.",
            "Chagua lugha unayopendelea ili upokee matangazo ya sauti au maandishi kwa urahisi.",
            "Wasiliana na majirani wazee au wenye changamoto za usafiri wanaoweza kuhitaji msaada wa kuhama.",
          ],
          link: "/map",
          linkLabel: "Angalia hali ya sasa",
        },
        {
          id: "during",
          label: "Wakati wa tahadhari",
          heading: "Kaa salama na ratibu msaada wa haraka",
          body: "Maelekezo rahisi ya usalama hufika kwenye simu, matangazo ya sauti, na wavuti huku maombi ya dharura yakiwaongoza wajitoleaji kufikia wanaohitaji msaada wa haraka.",
          detail:
            "Kwa sababu kila hatari huripotiwa kipekee, familia hazipati maelekezo yenye mkanganyiko bali hatua sahihi za kuokoa maisha papo hapo.",
          highlights: [
            { label: "Mwelekeo wazi", value: "Hatua maalum za kila hatari" },
            { label: "Msaada wa haraka", value: "Omba bila akaunti" },
            { label: "Ushirikiano", value: "Wajitoleaji waliothibitishwa" },
          ],
          steps: [
            "Fuata maelekezo rasmi ya kujikinga ndani au kuhama kwa aina husika ya onyo lililotolewa.",
            "Usitembee wala kuendesha gari ndani ya maji yanayotiririka, na epuka nyaya za umeme zilizoanguka.",
            "Tuma ombi la msaada wa dharura pamoja na eneo lako na mahitaji ya kiafya bila kuhitaji akaunti.",
            "Ripoti barabara zilizojaa maji, madaraja yaliyofungwa, au miti iliyoanguka ili timu zipite salama.",
            "Tunza chaji ya simu na fuatilia matangazo rasmi ya sauti hadi mamlaka zithibitishe usalama.",
          ],
          link: "/help",
          linkLabel: "Fungua msaada wa dharura",
        },
        {
          id: "after",
          label: "Baada ya tukio",
          heading: "Saidia urejeshaji na imarisha maandalizi",
          body: "Ripoti zilizothibitishwa, uthibitisho wa barabara salama, na kumbukumbu za matukio husaidia jamii kukagua uharibifu na kujiandaa vyema zaidi kwa msimu ujao.",
          detail:
            "Hatari huendelea hata baada ya mvua au tetemeko kusimama; maji yaliyotuama na nyufa za majengo zinahitaji taarifa rasmi kabla ya kurejea nyumbani.",
          highlights: [
            { label: "Kurejea salama", value: "Taarifa rasmi ya usalama" },
            { label: "Historia ya hatari", value: "Mwenendo wa misimu" },
            { label: "Nguvu ya jamii", value: "Mtandao wa wajitoleaji" },
          ],
          steps: [
            "Subiri taarifa rasmi ya usalama kabla ya kurudi kwenye nyumba au majengo yaliyoathirika.",
            "Kagua majengo kuona nyufa, uvujaji wa gesi, au hatari za umeme na epuka maji yaliyotuama.",
            "Shiriki taarifa za kweli kuhusu barabara zilizofunguliwa na vituo vya msaada kusaidia majirani.",
            "Angalia historia ya mwenendo wa hatari kujua maeneo yenye mafuriko au mitetemeko ya mara kwa mara.",
            "Jiunge na mtandao wa wajitoleaji wa mtaa wako na sasisha mfuko wako wa dharura kabla ya msimu ujao.",
          ],
          link: "/trends",
          linkLabel: "Tazama historia ya hatari",
        },
      ],
    },
    coverage: {
      heading: "Imejengwa kuendelea kutoa onyo hata umeme na mitandao ya simu ikikatika.",
      body: "Dhoruba na mafuriko mara nyingi hukata umeme na minara ya simu wakati taarifa zinapohitajika zaidi. MONJED inaunganisha vituo vya nishati ya jua, ufuatiliaji wa hali ya hewa na mitetemeko, na ripoti za jamii.",
      stat1Label: "Nishati ya kituo",
      stat1Value: "Nishati ya jua",
      stat2Label: "Muendelezo",
      stat2Value: "Bila mtandao",
      stat3Label: "Ufuatiliaji",
      stat3Value: "Hai 24/7",
      captionLeft: "Mabonde ya mito, pwani, na mikanda ya mitetemeko",
      captionRight: "Uangalizi endelevu wa kikanda",
    },
    assist: {
      helpHeading: "Unahitaji msaada wa dharura sasa hivi?",
      helpBody:
        "Tuma ombi la msaada wa dharura bila kufungua akaunti. Shiriki eneo lako, taja mahitaji ya kiafya au usafiri, na tazama hatua za usalama.",
      helpCta: "Omba msaada wa dharura",
      volHeading: "Saidia kulinda mtaa wako.",
      volBody:
        "Sajili ujuzi wako, usafiri ulio nao, na eneo lako mara moja. Wajitoleaji waliothibitishwa hupokea majukumu wazi wakazi wanapohitaji msaada.",
      volCta: "Jiunge kama mjitoleaji",
    },
    faq: {
      heading: "Jinsi MONJED inavyohakikisha maonyo yako wazi na ya kuaminika",
      items: [
        {
          q: "MONJED hufuatilia hatari zipi za asili?",
          a: "MONJED hufuatilia mafuriko, matetemeko ya ardhi, dhoruba kali, joto kali, maporomoko ya ardhi, na hatari za pwani, kila moja ikipimwa kipekee.",
        },
        {
          q: "Tahadhari huendeleaje kufanya kazi umeme au mtandao wa simu ukikatika?",
          a: "Vituo vya ufuatiliaji hutumia nishati ya jua na mawasiliano ya redio ya masafa marefu yasiyotegemea umeme au minara ya simu.",
        },
        {
          q: "Kwa nini maonyo ya mafuriko na matetemeko hayachanganywi katika alama moja?",
          a: "Mji unaweza kukumbwa na mafuriko bila tetemeko, au tetemeko wakati wa kiangazi. Kutenganisha kila hatari huepusha mkanganyiko na kutoa maelekezo sahihi.",
        },
        {
          q: "Je, ninahitaji akaunti ili kuomba msaada wa dharura?",
          a: "Hapana. Mtu yeyote anaweza kuomba msaada wa dharura bila kuingia. Akaunti ya bure inakusaidia kuhifadhi eneo na lugha yako.",
        },
        {
          q: "Taarifa za hali ya hewa na viwango vya hatari husasishwa mara ngapi?",
          a: "Data za mvua, hali ya hewa, na mitetemeko husasishwa mfululizo mchana na usiku, pamoja na ripoti za haraka kutoka vituo vya eneo na wananchi.",
        },
        {
          q: "Ni lugha zipi na chaguzi zipi za upatikanaji zinazotumika?",
          a: "MONJED hutoa tahadhari kwa Kiswahili, Kiingereza, Kiarabu, na Kifaransa, ikiwa na matangazo ya sauti ya asili, manukuu ya kuona, na miongozo ya msaada wa usafiri.",
        },
        {
          q: "Ripoti za jamii na maombi ya dharura huthibitishwaje?",
          a: "Waratibu wa shughuli na wajitoleaji waliothibitishwa hukagua maombi ya dharura ili kuhakikisha msaada wa haraka unafika haraka na kuondoa taarifa zisizo sahihi.",
        },
        {
          q: "Halmashauri, shule, au viwanda vinawezaje kushirikiana na MONJED?",
          a: "Serikali za mitaa, viwanda, shule, na mashirika ya kibinadamu yanaweza kufunga vituo vya nishati ya jua na kupokea maonyo ya moja kwa moja kupitia ukurasa wetu wa Wasiliana.",
        },
      ],
    },
    footer: {
      tagline:
        "Mfumo wa umma wa tahadhari ya mapema, ripoti za jamii, na uratibu wa dharura wa ndani.",
      bottomLeft: "Maonyo tofauti na wazi kwa kila hatari ya asili.",
      bottomRight: "MONJED · Huduma ya Tahadhari ya Mapema",
      appBottomLeft: "Alama za mafuriko na matetemeko hazichanganywi kamwe.",
      appBottomRight: "MONJED · Tahadhari ya Mapema",
    },
  },
};

const LanguageContext = createContext({
  lang: "en",
  dir: "ltr",
  setLang: () => {},
  t: TRANSLATIONS.en,
  languages: SITE_LANGUAGES,
});

function readInitialLang() {
  if (typeof window === "undefined") return "en";
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved && VALID_CODES.has(saved)) return saved;
  } catch {
    // ignore storage errors
  }
  return "en";
}

export function LanguageProvider({ children }) {
  const [lang, setLangState] = useState(readInitialLang);

  const meta =
    SITE_LANGUAGES.find((item) => item.code === lang) || SITE_LANGUAGES[0];

  useEffect(() => {
    document.documentElement.lang = meta.code;
    document.documentElement.dir = meta.dir;
    try {
      window.localStorage.setItem(STORAGE_KEY, meta.code);
    } catch {
      // ignore storage errors
    }
  }, [meta.code, meta.dir]);

  const setLang = (next) => {
    const normalized = String(next || "en").toLowerCase();
    if (VALID_CODES.has(normalized)) {
      setLangState(normalized);
    }
  };

  const value = useMemo(
    () => ({
      lang: meta.code,
      dir: meta.dir,
      setLang,
      t: TRANSLATIONS[meta.code] || TRANSLATIONS.en,
      languages: SITE_LANGUAGES,
    }),
    [meta.code, meta.dir]
  );

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useLanguage() {
  return useContext(LanguageContext);
}
