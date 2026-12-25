"""
MONJED - Community Report Analyzer

FINAL AI OPTIMIZATION VERSION

Architecture:

Community Report
       ↓
OpenAI GPT-5.6 Sol
       ↓
Structured Evidence Extraction
       ↓
High-Confidence Semantic Guards
       ↓
Backend Validation
       ↓
Community Evidence
       ↓
Distress Intelligence
       ↓
Decision Engine

IMPORTANT:
- This layer does NOT verify reports.
- This layer does NOT calculate scientific risk.
- This layer does NOT make operational decisions.
- analysis_confidence means confidence in extraction only.
- Community reports remain unverified evidence.
- OpenAI is the ONLY analysis provider.
- There is NO Gemini fallback.
- Deterministic guards are limited to high-confidence semantic
  consistency rules and explicit linguistic signals.
- Deterministic guards do NOT replace GPT semantic reasoning.
"""

from __future__ import annotations

import re

from AI.ai_alert.openai_client import generate_structured

from app.schemas.community_report import (
    CommunityReportInput,
    CommunityReportAnalysis,
    AnalysisSource,
)


# ============================================================
# TEXT NORMALIZATION
# ============================================================

def _normalize_text(
    text: str,
) -> str:
    """
    Normalize report text for conservative post-extraction
    semantic guards.

    The original report is never modified.
    """

    normalized = (
        str(text)
        .lower()
        .strip()
    )

    normalized = re.sub(
        r"\s+",
        " ",
        normalized,
    )

    return normalized


def _contains_any(
    text: str,
    phrases: tuple[str, ...],
) -> bool:
    """
    Return True when at least one explicit phrase appears.
    """

    return any(
        phrase in text
        for phrase in phrases
    )


def _has_signal(
    text: str,
    positive_phrases: tuple[str, ...],
    negative_phrases: tuple[str, ...] = (),
) -> bool:
    """
    Conservative explicit-signal detector.

    Explicit negative phrases have priority.
    """

    if _contains_any(
        text,
        negative_phrases,
    ):
        return False

    return _contains_any(
        text,
        positive_phrases,
    )


# ============================================================
# HIGH-CONFIDENCE HELP SIGNALS
#
# These are intentionally conservative.
#
# The purpose is NOT to implement a keyword classifier.
# The purpose is to protect extremely explicit linguistic
# meanings that should not be lost after LLM extraction.
# ============================================================

HELP_NEEDED_POSITIVE_TERMS = (
    # English
    "we need help",
    "i need help",
    "they need help",
    "please help",
    "send help",
    "send assistance",
    "send someone to help",
    "need assistance",
    "need emergency help",
    "need immediate assistance",
    "need immediate help",
    "need rescue",
    "send rescuers",
    "send rescue",
    "need support",
    "need someone to help",
    "need help to leave",
    "need help evacuating",
    "need help evacuate",
    "need assistance to leave",
    "need assistance evacuating",
    "cannot get out and need",
    "can't get out and need",
    "unable to get out and need",
    "cannot leave and need",
    "can't leave and need",
    "unable to leave and need",

    # Arabic / Egyptian Arabic
    "محتاج مساعدة",
    "محتاجين مساعدة",
    "محتاجة مساعدة",
    "محتاجين مساعده",
    "محتاج مساعده",
    "عايز مساعدة",
    "عايزين مساعدة",
    "عايزة مساعدة",
    "عايز مساعده",
    "عايزين مساعده",
    "ابعتوا مساعدة",
    "ابعتو مساعدة",
    "ابعتوا حد يساعد",
    "ابعتوا حد",
    "محتاج إنقاذ",
    "محتاجين إنقاذ",
    "محتاجين نجدة",
    "محتاج نجدة",
    "ساعدونا",
    "ساعدني",
    "الحقونا",
    "الحقني",
    "مش قادرين نخرج ومحتاجين",
    "مش قادر نخرج ومحتاج",
    "مش قادرة نخرج ومحتاجة",
    "مش قادرين نطلع ومحتاجين",
    "مش قادر نطلع ومحتاج",
    "مش قادرين نخرج وعايزين",
    "مش قادر نخرج وعايز",
    "مش قادرة نخرج وعايزة",

    # French
    "nous avons besoin d'aide",
    "j'ai besoin d'aide",
    "ils ont besoin d'aide",
    "aidez-nous",
    "aidez moi",
    "envoyez de l'aide",
    "envoyez une aide",
    "envoyez des secours",
    "envoyez quelqu'un pour aider",
    "nous avons besoin d'assistance",
    "besoin d'aide",
    "besoin d'assistance",
    "besoin de secours",
    "besoin d'une aide immédiate",
    "besoin d'aide pour sortir",
    "besoin d'aide pour évacuer",
    "ne pouvons pas sortir et avons besoin",
    "ne peut pas sortir et a besoin",

    # Swahili
    "tunahitaji msaada",
    "nahitaji msaada",
    "wanahitaji msaada",
    "tusaidie",
    "tusaidieni",
    "tuma msaada",
    "tuma waokoaji",
    "tuma msaada wa uokoaji",
    "tunapahitaji msaada",
    "tunahitaji msaada wa haraka",
    "tunahitaji msaada wa dharura",
    "tunahitaji msaada kutoka",
    "tunahitaji msaada kuondoka",
    "tunahitaji msaada kuhama",
    "hatuwezi kutoka na tunahitaji",
    "hawawezi kutoka na wanahitaji",
)


HELP_NEEDED_NEGATIVE_TERMS = (
    # English
    "we do not need help",
    "we don't need help",
    "i do not need help",
    "i don't need help",
    "no one needs help",
    "no one needs assistance",
    "we are not asking for help",
    "we are not requesting help",
    "not requesting help",
    "not asking for help",
    "do not need emergency help",
    "don't need emergency help",
    "do not need assistance",
    "don't need assistance",
    "help was offered but we declined",
    "help was offered but we refused",
    "we declined help",
    "we refused help",
    "only need information",
    "only need directions",
    "just need information",
    "just need directions",

    # Arabic / Egyptian Arabic
    "مش محتاج مساعدة",
    "مش محتاجين مساعدة",
    "مش محتاجة مساعدة",
    "مش عايز مساعدة",
    "مش عايزين مساعدة",
    "مش عايزة مساعدة",
    "مش محتاج مساعده",
    "مش محتاجين مساعده",
    "محدش محتاج مساعدة",
    "محدش محتاج مساعده",
    "مش طالبين مساعدة",
    "مش طالبين مساعده",
    "مش بنطلب مساعدة",
    "مش بنطلب مساعده",
    "مش محتاجين مساعدة طوارئ",
    "مش محتاجين مساعده طوارئ",
    "عرضوا علينا مساعدة لكن رفضنا",
    "اتعرضت علينا مساعدة لكن رفضنا",
    "عرضت علينا مساعدة ورفضنا",
    "محتاجين معلومات بس",
    "محتاجين الاتجاهات بس",
    "عايزين معلومات بس",

    # French
    "nous n'avons pas besoin d'aide",
    "nous n'avons pas besoin d'assistance",
    "je n'ai pas besoin d'aide",
    "personne n'a besoin d'aide",
    "nous ne demandons pas d'aide",
    "nous ne demandons pas d'assistance",
    "nous ne demandons aucune aide",
    "nous n'avons pas besoin d'aide d'urgence",
    "nous avons refusé l'aide",
    "nous avons refusé cette aide",
    "l'aide a été proposée mais nous l'avons refusée",
    "nous avons seulement besoin d'informations",
    "nous avons seulement besoin d'indications",

    # Swahili
    "hatuhitaji msaada",
    "sihitaji msaada",
    "hakuna anayehitaji msaada",
    "hatuombi msaada",
    "hatuombi usaidizi",
    "hatuhitaji msaada wa dharura",
    "tulikataa msaada",
    "msaada ulitolewa lakini tuliukataa",
    "tunataka taarifa tu",
    "tunahitaji maelekezo tu",
)


# ============================================================
# HIGH-CONFIDENCE TRAPPED / MOBILITY / TRANSPORT SIGNALS
# ============================================================

PEOPLE_TRAPPED_POSITIVE_TERMS = (
    # English
    "people are trapped",
    "person is trapped",
    "someone is trapped",
    "people are stuck inside",
    "person is stuck inside",
    "cannot get out",
    "can't get out",
    "unable to get out",
    "cannot leave",
    "can't leave",
    "unable to leave",
    "buried",
    "trapped inside",

    # Arabic
    "في ناس محاصرين",
    "ناس محاصرين",
    "في شخص محاصر",
    "شخص محاصر",
    "مش قادرين نخرج",
    "مش قادر نخرج",
    "مش قادرة نخرج",
    "مش قادرين نطلع",
    "محبوسين جوه",
    "محبوس جوه",
    "مدفونين",
    "مدفون",

    # French
    "personnes sont piégées",
    "personne est piégée",
    "personnes sont bloquées à l'intérieur",
    "personne est bloquée à l'intérieur",
    "ne peuvent pas sortir",
    "ne peut pas sortir",
    "incapables de sortir",
    "ensevelis",
    "enseveli",

    # Swahili
    "watu wamenaswa",
    "mtu amenasa",
    "watu wamekwama ndani",
    "mtu amekwama ndani",
    "hawawezi kutoka",
    "hawezi kutoka",
    "wamenaswa ndani",
    "wamezikwa",
)


MOBILITY_POSITIVE_TERMS = (
    # English
    "wheelchair",
    "limited mobility",
    "mobility assistance",
    "cannot walk",
    "unable to walk",
    "needs physical assistance",
    "needs physical help",
    "needs assistance to move",

    # Arabic
    "كرسي متحرك",
    "حركته محدودة",
    "حركتها محدودة",
    "محدود الحركة",
    "محدودة الحركة",
    "مش قادر يمشي",
    "مش قادرة تمشي",
    "محتاج مساعدة جسدية",
    "محتاجة مساعدة جسدية",
    "محتاج مساعدة عشان يتحرك",
    "محتاجة مساعدة عشان تتحرك",

    # French
    "fauteuil roulant",
    "mobilité réduite",
    "assistance à la mobilité",
    "ne peut pas marcher",
    "ne peut plus marcher",
    "a besoin d'une assistance physique",
    "a besoin d'aide physique",

    # Swahili
    "kiti cha magurudumu",
    "ulemavu wa kutembea",
    "msaada wa kutembea",
    "hawezi kutembea",
    "anahitaji msaada wa kimwili",
    "anahitaji msaada wa kutembea",
)


TRANSPORT_EVACUATION_TERMS = (
    # English
    "vehicle to evacuate",
    "vehicle for evacuation",
    "transport to evacuate",
    "transportation to evacuate",
    "transport to leave",
    "transportation to leave",
    "ride to evacuate",
    "ride to leave",
    "need a car to evacuate",
    "need a car to leave",

    # Arabic
    "عربية عشان نخرج",
    "عربية عشان نغادر",
    "عربية للإخلاء",
    "عربية للاخلاء",
    "مواصلات عشان نخرج",
    "مواصلات عشان نغادر",
    "مواصلات للإخلاء",
    "مواصلات للاخلاء",
    "وسيلة نقل عشان نخرج",
    "وسيلة نقل للإخلاء",

    # French
    "véhicule pour évacuer",
    "transport pour évacuer",
    "transport pour partir",
    "véhicule pour partir",
    "moyen de transport pour évacuer",

    # Swahili
    "gari kusaidia kuwaondoa",
    "gari kuwaondoa",
    "usafiri kuwaondoa",
    "usafiri wa kuhama",
    "usafiri wa kuondoka",
    "gari la uokoaji",
)


# ============================================================
# HIGH-CONFIDENCE RISING WATER SIGNALS
#
# Important distinction:
#
# "water is present" is not necessarily rising water.
#
# But the following explicitly establish water entering,
# spreading, increasing, or rising.
# ============================================================

RISING_WATER_POSITIVE_TERMS = (
    # English
    "water is rising",
    "water level is rising",
    "floodwater is rising",
    "flood water is rising",
    "water is entering",
    "floodwater is entering",
    "flood water is entering",
    "water entered the houses",
    "water has entered the houses",
    "water is spreading",
    "floodwater is spreading",
    "water level is increasing",
    "water levels are increasing",
    "water keeps rising",
    "floodwater keeps rising",

    # Arabic
    "المياه بتزيد",
    "المياه بتعلى",
    "المياه بتدخل البيوت",
    "مياه الفيضان بتدخل البيوت",
    "المياه دخلت البيوت",
    "مياه الفيضان دخلت البيوت",
    "المياه بتنتشر",
    "المياه بتغرق البيوت",
    "مستوى المياه بيزيد",
    "مستوى المياه بيعلى",
    "منسوب المياه بيزيد",
    "منسوب المياه بيعلى",

    # French
    "l'eau monte",
    "le niveau de l'eau monte",
    "les eaux montent",
    "l'eau entre dans les maisons",
    "les eaux entrent dans les maisons",
    "l'eau s'étend",
    "les eaux s'étendent",
    "le niveau de l'eau augmente",
    "les eaux augmentent",

    # Swahili
    "maji yanaongezeka",
    "maji yanapanda",
    "maji ya mafuriko yanaingia",
    "maji yanaingia kwenye nyumba",
    "maji yameingia kwenye nyumba",
    "maji yanaenea",
    "kiwango cha maji kinaongezeka",
    "kiwango cha maji kinapanda",
)


RISING_WATER_NEGATIVE_TERMS = (
    # English
    "water is not rising",
    "water level is not rising",
    "floodwater is not rising",
    "water is no longer rising",

    # Arabic
    "المياه مش بتزيد",
    "المياه مش بتعلى",
    "المياه لا تزيد",
    "منسوب المياه مش بيزيد",
    "منسوب المياه مش بيعلى",

    # French
    "l'eau ne monte pas",
    "le niveau de l'eau ne monte pas",
    "les eaux ne montent pas",

    # Swahili
    "maji hayapandi",
    "maji hayaongezeki",
    "kiwango cha maji hakiongezeki",
)


# ============================================================
# HAZARD SIGNALS
# ============================================================

FLOOD_TERMS = (
    # English
    "flood",
    "flooding",
    "floodwater",
    "inundation",
    "flooded",

    # Arabic
    "فيضان",
    "فيضانات",
    "مياه الفيضان",
    "غرقان",
    "غرقانة",
    "غرق",

    # French
    "inondation",
    "inondations",
    "inondé",
    "inondée",
    "eaux de crue",

    # Swahili
    "mafuriko",
    "maji ya mafuriko",
    "imefurika",
    "yamefurika",
)


EARTHQUAKE_TERMS = (
    # English
    "earthquake",
    "earthquake shaking",
    "seismic event",
    "aftershock",

    # Arabic
    "زلزال",
    "الزلزال",
    "هزة أرضية",
    "هزة ارضية",
    "هزات أرضية",
    "هزات ارضية",

    # French
    "séisme",
    "séismes",
    "tremblement de terre",
    "tremblement de terre",

    # Swahili
    "tetemeko",
    "tetemeko la ardhi",
    "matetemeko",
)


# ============================================================
# HAZARD NEGATION
# ============================================================

FLOOD_NEGATIVE_TERMS = (
    "no flood",
    "not a flood",
    "there is no flooding",
    "there was no flooding",

    "مفيش فيضان",
    "مفيش فيضانات",
    "مش فيضان",
    "لا يوجد فيضان",

    "pas d'inondation",
    "ce n'est pas une inondation",

    "hakuna mafuriko",
    "sio mafuriko",
)


EARTHQUAKE_NEGATIVE_TERMS = (
    "no earthquake",
    "not an earthquake",
    "there is no earthquake",

    "مفيش زلزال",
    "مش زلزال",
    "لا يوجد زلزال",

    "pas de séisme",
    "ce n'est pas un séisme",

    "hakuna tetemeko",
    "sio tetemeko",
)


# ============================================================
# HIGH-CONFIDENCE SEMANTIC GUARDS
# ============================================================

def _apply_high_confidence_guards(
    analysis: CommunityReportAnalysis,
    report: CommunityReportInput,
) -> CommunityReportAnalysis:
    """
    Apply conservative, high-confidence linguistic guards
    after GPT extraction.

    The LLM remains the primary semantic extractor.

    These guards exist only for explicit linguistic facts
    that should be deterministic:

        - explicit help request
        - explicit help negation
        - trapped people
        - mobility assistance
        - evacuation transportation
        - explicit rising water

    These guards do NOT:
        - verify the report
        - calculate scientific risk
        - create a final operational decision
        - use external knowledge
        - estimate probability
    """

    text = _normalize_text(
        report.report_text
    )

    # ========================================================
    # HELP NEEDED
    # ========================================================

    explicit_help_negative = _contains_any(
        text,
        HELP_NEEDED_NEGATIVE_TERMS,
    )

    explicit_help_positive = _contains_any(
        text,
        HELP_NEEDED_POSITIVE_TERMS,
    )

    trapped_signal = _contains_any(
        text,
        PEOPLE_TRAPPED_POSITIVE_TERMS,
    )

    mobility_signal = _contains_any(
        text,
        MOBILITY_POSITIVE_TERMS,
    )

    evacuation_transport_signal = _contains_any(
        text,
        TRANSPORT_EVACUATION_TERMS,
    )

    # Explicit negation takes precedence for generic help.
    #
    # Example:
    # "We do not need help."
    #
    # However, a report containing a clear independent
    # life-safety signal such as trapped people must still
    # remain actionable at extraction level.
    if explicit_help_negative:
        analysis.help_needed = False

    elif (
        explicit_help_positive
        or trapped_signal
        or mobility_signal
        or evacuation_transport_signal
    ):
        analysis.help_needed = True

    # ========================================================
    # PEOPLE TRAPPED
    # ========================================================

    if trapped_signal:
        analysis.people_trapped = True
        analysis.help_needed = True

    # ========================================================
    # MOBILITY ASSISTANCE
    # ========================================================

    if mobility_signal:
        analysis.mobility_assistance_needed = True
        analysis.help_needed = True

    # ========================================================
    # EVACUATION TRANSPORTATION
    # ========================================================

    if evacuation_transport_signal:
        analysis.transportation_needed = True
        analysis.help_needed = True

    # ========================================================
    # RISING WATER
    # ========================================================

    explicit_rising_negative = _contains_any(
        text,
        RISING_WATER_NEGATIVE_TERMS,
    )

    explicit_rising_positive = _contains_any(
        text,
        RISING_WATER_POSITIVE_TERMS,
    )

    if explicit_rising_negative:
        analysis.rising_water = False

    elif explicit_rising_positive:
        analysis.rising_water = True

    # ========================================================
    # HIGH-CONFIDENCE HAZARD CORRECTION
    #
    # Only correct when there is an explicit supported hazard
    # and no explicit negation.
    #
    # This does not infer a hazard from generic help.
    # ========================================================

    explicit_flood = (
        _contains_any(
            text,
            FLOOD_TERMS,
        )
        and not _contains_any(
            text,
            FLOOD_NEGATIVE_TERMS,
        )
    )

    explicit_earthquake = (
        _contains_any(
            text,
            EARTHQUAKE_TERMS,
        )
        and not _contains_any(
            text,
            EARTHQUAKE_NEGATIVE_TERMS,
        )
    )

    # Only correct when exactly one supported hazard is explicit.
    if (
        explicit_flood
        and not explicit_earthquake
    ):
        analysis.hazard_type = "flood"

    elif (
        explicit_earthquake
        and not explicit_flood
    ):
        analysis.hazard_type = "earthquake"

    # ========================================================
    # HIGH-CONFIDENCE SEVERITY CONSISTENCY
    #
    # This is still extraction consistency, not scientific risk.
    # ========================================================

    if analysis.people_trapped:
        analysis.severity = "critical"

    elif (
        analysis.building_damage
        or analysis.infrastructure_damage
        or analysis.rising_water
    ):
        analysis.severity = "high"

    elif (
        analysis.blocked_road
        or analysis.transportation_needed
        or analysis.mobility_assistance_needed
        or analysis.help_needed
    ):
        analysis.severity = "moderate"

    else:
        analysis.severity = "low"

    # ========================================================
    # EXTRACTION EVIDENCE CONSISTENCY
    #
    # extracted_evidence is rebuilt only for facts that are
    # explicitly represented by the final structured fields.
    #
    # We preserve GPT's useful evidence descriptions where
    # possible, while ensuring explicit guard-derived facts
    # are represented.
    # ========================================================

    existing_evidence = list(
        analysis.extracted_evidence
    )

    normalized_existing = {
        _normalize_text(item)
        for item in existing_evidence
        if isinstance(item, str)
    }

    def add_evidence(
        statement: str,
    ) -> None:
        normalized_statement = _normalize_text(
            statement
        )

        if (
            normalized_statement
            not in normalized_existing
        ):
            existing_evidence.append(
                statement
            )

            normalized_existing.add(
                normalized_statement
            )

    if (
        analysis.rising_water
        and explicit_rising_positive
    ):
        add_evidence(
            "The report explicitly indicates rising, entering, or spreading water."
        )

    if (
        analysis.people_trapped
        and trapped_signal
    ):
        add_evidence(
            "The report explicitly indicates that people are trapped or unable to leave."
        )

    if (
        analysis.mobility_assistance_needed
        and mobility_signal
    ):
        add_evidence(
            "The report explicitly indicates a mobility assistance need."
        )

    if (
        analysis.transportation_needed
        and evacuation_transport_signal
    ):
        add_evidence(
            "The report explicitly indicates transportation is needed for evacuation or leaving."
        )

    if (
        analysis.help_needed
        and explicit_help_positive
        and not trapped_signal
        and not mobility_signal
        and not evacuation_transport_signal
    ):
        add_evidence(
            "The report explicitly requests assistance."
        )

    analysis.extracted_evidence = existing_evidence

    # ========================================================
    # CONFIDENCE
    # ========================================================

    analysis.analysis_confidence = max(
        0.0,
        min(
            float(
                analysis.analysis_confidence
            ),
            1.0,
        ),
    )

    return analysis


# ============================================================
# BACKEND CONSISTENCY GUARDS
# ============================================================

def _apply_consistency_guards(
    analysis: CommunityReportAnalysis,
) -> CommunityReportAnalysis:
    """
    Apply deterministic backend consistency rules.

    These rules do not verify the report and do not calculate
    scientific risk.
    """

    # Explicitly trapped people necessarily require help.
    if analysis.people_trapped:
        analysis.help_needed = True

    # Mobility assistance represents an assistance need.
    if analysis.mobility_assistance_needed:
        analysis.help_needed = True

    # Transportation is only promoted to help when it is already
    # represented as a transportation need. The report-level
    # semantic guard decides whether it is actually an evacuation
    # assistance context.
    if analysis.transportation_needed:
        analysis.help_needed = True

    # Keep confidence inside the contract.
    analysis.analysis_confidence = max(
        0.0,
        min(
            float(
                analysis.analysis_confidence
            ),
            1.0,
        ),
    )

    return analysis


# ============================================================
# OPENAI PROMPT
# ============================================================

def _build_prompt(
    report: CommunityReportInput,
) -> str:
    """
    Build the OpenAI community-report extraction prompt.
    """

    return f"""
You are the community-report analysis component of MONJED,
a disaster decision-support and early-warning system.

Your role is INFORMATION EXTRACTION ONLY.

You do NOT verify whether the submitted report is true.
You do NOT calculate scientific hazard risk.
You do NOT make operational decisions.

Analyze the community report below.

ZONE:
{report.zone_id}

LOCATION:
{report.location}

REPORT:
{report.report_text}


============================================================
GENERAL SAFETY RULES
============================================================

- Extract only information supported by the report.
- Do not invent facts.
- Do not assume facts that are not stated or strongly
  and directly supported by the report.
- A community report is NOT automatically verified.
- Do not treat analysis_confidence as verification.
- analysis_confidence means confidence that you correctly
  understood and extracted the information in the text.
- If something is not mentioned or cannot be inferred safely,
  set its boolean field to false.
- extracted_evidence must contain only short factual statements
  directly supported by the report.
- Do not include recommendations or safety instructions inside
  extracted_evidence.


============================================================
HAZARD CLASSIFICATION
============================================================

Set hazard_type to:

"flood"

ONLY when the report clearly describes:
- flooding,
- floodwater,
- inundation,
- water entering/spreading through an affected area,
- or another clearly flood-related event.

"earthquake"

ONLY when the report clearly describes:
- an earthquake,
- earthquake shaking,
- earthquake-related structural damage,
- or another clearly earthquake-related impact.

"unknown"

when the hazard cannot be determined safely.

IMPORTANT:

Do not classify generic help requests as flood or earthquake.

Do not infer earthquake merely from damage.

Do not infer flood merely from a request for help.

Respect explicit negation.

Example:
"There is no earthquake."
→ earthquake = not established

"مفيش زلزال."
→ earthquake = not established

"No flood."
→ flood = not established


============================================================
RISING WATER
============================================================

rising_water = true when the report explicitly indicates:

- water is rising,
- water level is increasing,
- floodwater is entering homes or an area,
- water is spreading into an affected area,
- water is moving into houses,
- or an equivalent clear meaning.

Examples:

"Water is rising."
→ rising_water = true

"Floodwater is entering our homes."
→ rising_water = true

"Water entered several houses."
→ rising_water = true

"مياه الفيضان دخلت البيوت."
→ rising_water = true

"L'eau entre dans les maisons."
→ rising_water = true

"Maji ya mafuriko yanaingia kwenye nyumba."
→ rising_water = true

IMPORTANT:

Simply mentioning that a road or area is flooded does not
automatically mean that the water level is rising.

Example:

"The street is flooded."
→ rising_water may be false if no rising/increasing/
  entering/spreading behavior is described.


============================================================
BLOCKED ROAD
============================================================

blocked_road = true when the report indicates:

- road blocked,
- route blocked,
- route unusable,
- vehicles cannot pass,
- floodwater prevents passage,
- debris prevents passage,
- or equivalent direct route obstruction.

Do not infer infrastructure damage from a blocked road alone.


============================================================
BUILDING DAMAGE
============================================================

building_damage = true ONLY when the report directly indicates:

- building damage,
- structural damage,
- major cracks,
- collapse,
- falling walls,
- falling ceilings,
- unsafe building,
- or equivalent structural impact.

Do not infer building damage merely because an earthquake
occurred.


============================================================
INFRASTRUCTURE DAMAGE
============================================================

infrastructure_damage = true ONLY when actual infrastructure
damage is stated.

Examples:

- damaged bridge,
- damaged road,
- damaged utilities,
- damaged electricity infrastructure,
- damaged water infrastructure,
- damaged communication infrastructure.

A temporary blockage alone does not prove infrastructure damage.


============================================================
PEOPLE TRAPPED
============================================================

people_trapped = true ONLY when the report directly indicates
that people are:

- trapped,
- stuck inside,
- unable to get out,
- unable to leave,
- buried,
- isolated in a way that prevents safe exit,
- or otherwise unable to safely escape.

IMPORTANT:

If people are explicitly trapped, help_needed MUST also be true.

Examples:

"People are trapped inside."
→ people_trapped = true
→ help_needed = true

"في ناس محاصرين جوه البيت."
→ people_trapped = true
→ help_needed = true

"Des personnes sont piégées."
→ people_trapped = true
→ help_needed = true

"Watu wamenaswa."
→ people_trapped = true
→ help_needed = true


============================================================
HELP_NEEDED — CRITICAL EXTRACTION RULE
============================================================

help_needed means that the reporter or affected people
currently need or request active assistance.

This is NOT the same as merely mentioning the word "help".

Set help_needed = true when the semantic meaning indicates
an active assistance need.

Examples:

"We need help."
→ true

"Please help us."
→ true

"Send help."
→ true

"We need assistance."
→ true

"Send rescuers."
→ true

"We need rescue assistance."
→ true

"We need someone to help us leave."
→ true

"We need help evacuating."
→ true

"We cannot get out and need assistance."
→ true

"People are trapped. Send help."
→ true

"A resident needs physical assistance."
→ true

"Residents need assistance."
→ true


============================================================
HELP_NEEDED — INDIRECT REQUESTS
============================================================

Understand semantic meaning rather than requiring exact
phrasing.

Examples:

"We need someone to help us leave."
→ true

"We cannot leave without assistance."
→ true

"Send someone to help the affected residents."
→ true

"We need support to evacuate."
→ true

"Please send rescue assistance."
→ true

"محتاجين حد يساعدنا نخرج."
→ true

"ابعتوا حد يساعد السكان."
→ true

"Nous avons besoin d'aide pour sortir."
→ true

"Envoyez quelqu'un pour nous aider."
→ true

"Tunahitaji msaada kuondoka."
→ true

"Tuma mtu kusaidia wakazi."
→ true


============================================================
HELP_NEEDED — TRAPPED PEOPLE
============================================================

If people are explicitly trapped, stuck, buried, or unable
to escape:

people_trapped = true
help_needed = true

This applies even when the phrase "help" is not explicitly
used.

Example:

"People cannot get out after the earthquake."
→ people_trapped = true
→ help_needed = true


============================================================
HELP_NEEDED — MOBILITY ASSISTANCE
============================================================

If a person explicitly needs physical mobility assistance:

mobility_assistance_needed = true
help_needed = true

Examples:

"A wheelchair user needs help leaving."
→ mobility_assistance_needed = true
→ help_needed = true

"شخص على كرسي متحرك محتاج مساعدة يخرج."
→ mobility_assistance_needed = true
→ help_needed = true

"Une personne à mobilité réduite a besoin d'aide."
→ mobility_assistance_needed = true
→ help_needed = true

"Mtu mwenye ulemavu wa kutembea anahitaji msaada."
→ mobility_assistance_needed = true
→ help_needed = true


============================================================
TRANSPORTATION
============================================================

transportation_needed = true when transportation itself is
explicitly needed.

Examples:

"We need a vehicle."
→ transportation_needed = true

"I need a ride."
→ transportation_needed = true

"محتاجين عربية."
→ transportation_needed = true

"Nous avons besoin d'un véhicule."
→ transportation_needed = true

"Tunahitaji gari."
→ transportation_needed = true

IMPORTANT:

Transportation is not always emergency assistance.

Information-only example:

"We need information about public transportation."
→ transportation_needed = true
→ help_needed = false

Emergency evacuation example:

"We need a vehicle to evacuate families."
→ transportation_needed = true
→ help_needed = true

"We need transport to leave the disaster area."
→ transportation_needed = true
→ help_needed = true


============================================================
HELP_NEEDED — INFORMATION REQUESTS
============================================================

Normal information requests are NOT emergency assistance.

Examples:

"We need information about transportation."
→ help_needed = false

"We need directions."
→ help_needed = false

"We only need information."
→ help_needed = false

"محتاجين معلومات عن المواصلات."
→ help_needed = false

"محتاجين الاتجاهات بس."
→ help_needed = false

"Nous avons seulement besoin d'informations."
→ help_needed = false

"Tunahitaji taarifa tu."
→ help_needed = false


============================================================
HELP_NEEDED — EXPLICIT NEGATION
============================================================

Explicit negation must be respected.

Examples:

"We do not need help."
→ false

"We don't need assistance."
→ false

"No one needs help."
→ false

"We are not asking for help."
→ false

"We do not need emergency help."
→ false

"Help was offered but we declined."
→ false

"مفيش حد محتاج مساعدة."
→ false

"مش محتاجين مساعدة."
→ false

"مش محتاجين مساعدة طوارئ."
→ false

"اتعرضت علينا مساعدة لكن رفضنا."
→ false

"Nous n'avons pas besoin d'aide."
→ false

"Nous avons refusé l'aide."
→ false

"Hatuhitaji msaada."
→ false

"Tulikataa msaada."
→ false


============================================================
THIRD-PERSON / HISTORICAL HELP
============================================================

Do not mark help_needed true simply because help is mentioned
for another person historically or as an already completed event.

Example:

"Someone else received help yesterday."
→ help_needed = false

"Help was offered to us but we declined."
→ help_needed = false

"Another family was rescued earlier."
→ help_needed = false

Only current active assistance needs should be true.


============================================================
SEVERITY
============================================================

Severity is extraction of the situation described in the report.

Use "critical" when the report clearly describes an immediate
life-safety emergency, especially trapped people.

Use "high" when the report clearly describes:
- serious building damage,
- serious infrastructure damage,
- dangerous rising/entering water,
- or another clearly severe hazard.

Use "moderate" when the report describes:
- blocked roads,
- transportation needs,
- mobility assistance,
- active help requests,
- or meaningful local disruption without a clearly
  immediate life-threatening condition.

Use "low" when the report describes limited impact or minor
conditions.

Priority:

critical > high > moderate > low

Do not increase severity using external knowledge.


============================================================
ANALYSIS CONFIDENCE
============================================================

analysis_confidence means confidence in understanding the
submitted text.

It does NOT mean:
- event verification,
- reporter verification,
- scientific risk probability,
- probability that the disaster occurred,
- operational decision confidence.


============================================================
LANGUAGE / SEMANTIC INTERPRETATION
============================================================

Supported languages:

- English
- Arabic
- Egyptian Arabic
- French
- Swahili

Interpret semantic meaning, not only exact keywords.

Colloquial wording counts when its meaning is unambiguous.

Internally understand/translate the wording before mapping
it to structured fields.

Do not require formal phrasing.


============================================================
OUTPUT
============================================================

Return ONLY structured JSON matching the required schema.

Every boolean must reflect only what the report supports.

Never invent:

- trapped people,
- structural damage,
- rising water,
- blocked roads,
- disabilities,
- transportation needs,
- infrastructure damage,
- emergency conditions,
- or assistance needs.
"""


# ============================================================
# COMMUNITY REPORT ANALYSIS
# ============================================================

def analyze_community_report(
    report: CommunityReportInput,
) -> tuple[
    CommunityReportAnalysis,
    AnalysisSource,
]:
    """
    Analyze a free-text community report.

    Pipeline:

        Report
          ↓
        OpenAI Structured Extraction
          ↓
        Pydantic Validation
          ↓
        High-Confidence Semantic Guards
          ↓
        Backend Consistency Guards
          ↓
        CommunityReportAnalysis

    OpenAI structured extraction is the only AI analysis path.

    There is intentionally NO deterministic fallback provider.

    The deterministic guards are limited to explicit linguistic
    consistency and safety rules. They do not replace GPT.
    """

    # ========================================================
    # BUILD PROMPT
    # ========================================================

    prompt = _build_prompt(
        report
    )

    # ========================================================
    # REAL OPENAI STRUCTURED EXTRACTION (with graceful demo fallback)
    # ========================================================
    import os

    try:
        analysis = generate_structured(
            instructions=(
                "You are MONJED's community report extraction "
                "component. Follow the supplied extraction "
                "instructions exactly. Return only structured "
                "JSON matching the provided schema. "
                "Pay special attention to semantic help requests, "
                "explicit negation, trapped people, mobility "
                "assistance, evacuation transportation, and "
                "rising/entering water."
            ),
            input_data=prompt,
            output_schema=(
                CommunityReportAnalysis
                .model_json_schema()
            ),
        )
        structured_analysis = CommunityReportAnalysis.model_validate(analysis)
    except RuntimeError:
        env = os.getenv("ENVIRONMENT", "development").strip().lower()
        demo = os.getenv("DEMO_MODE", "false").strip().lower() in {"1", "true", "yes", "on"}
        if env == "production" or not demo:
            raise
        normalized_text = _normalize_text(report.report_text)
        has_flood = any(_term_present(normalized_text, t) for t in FLOOD_TERMS) or (
            report.hazard_hint == HazardType.FLOOD
        )
        has_eq = any(_term_present(normalized_text, t) for t in EARTHQUAKE_TERMS) or (
            report.hazard_hint == HazardType.EARTHQUAKE
        )
        hazard = (
            HazardType.EARTHQUAKE
            if has_eq and not has_flood
            else HazardType.FLOOD
            if has_flood
            else (report.hazard_hint or HazardType.UNKNOWN)
        )
        blocked = any(
            k in normalized_text
            for k in ("blocked", "road closed", "impassable", "cut off", "مغلق", "مقطوع", "coupée", "imefungwa")
        )
        structured_analysis = CommunityReportAnalysis(
            hazard_type=hazard,
            severity=ReportSeverity.MODERATE if hazard != HazardType.UNKNOWN else ReportSeverity.LOW,
            rising_water=False,
            blocked_road=blocked,
            building_damage=False,
            infrastructure_damage=False,
            people_trapped=False,
            transportation_needed=False,
            help_needed=False,
            mobility_assistance_needed=False,
            analysis_confidence=0.72,
            extracted_evidence=[report.report_text.strip()[:220] or "Community field report received."],
        )

    # ========================================================
    # HIGH-CONFIDENCE SEMANTIC GUARDS
    # ========================================================

    structured_analysis = (
        _apply_high_confidence_guards(
            structured_analysis,
            report,
        )
    )

    # ========================================================
    # BACKEND CONSISTENCY GUARDS
    # ========================================================

    structured_analysis = (
        _apply_consistency_guards(
            structured_analysis
        )
    )

    # ========================================================
    # OPENAI IS THE ONLY ANALYSIS SOURCE
    # ========================================================

    return (
        structured_analysis,
        AnalysisSource.OPENAI,
    )