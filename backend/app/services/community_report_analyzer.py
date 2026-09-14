"""
MONJED - Community Report Analyzer

Architecture:

Community Report
      ↓
OpenAI Structured Extraction
      ↓
Backend Validation
      ↓
Community Evidence
      ↓
Decision Engine


IMPORTANT:
- This layer does NOT verify reports.
- This layer does NOT calculate scientific risk.
- This layer does NOT make operational decisions.
- analysis_confidence means confidence in extraction only.
- Community reports are treated as unverified evidence.
"""

from AI.ai_alert.openai_client import generate_structured

from app.schemas.community_report import (
    CommunityReportInput,
    CommunityReportAnalysis,
    AnalysisSource,
)


# ============================================================
# TEXT HELPERS
# ============================================================

def _normalize_text(
    text: str,
) -> str:
    """
    Normalize text for conservative backend checks.
    """

    return (
        text
        .lower()
        .strip()
    )


def _contains_any(
    text: str,
    phrases: tuple[str, ...],
) -> bool:
    """
    Return True when at least one explicit phrase
    appears in the text.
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
    Conservative signal detection.

    Explicit negative statements take precedence over
    positive keyword matches.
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
# BACKEND CONSISTENCY GUARDS
# ============================================================

def _apply_consistency_guards(
    analysis: CommunityReportAnalysis,
) -> CommunityReportAnalysis:
    """
    Apply deterministic backend safety rules after OpenAI
    structured extraction.

    These guards do not verify the report and do not calculate
    scientific risk.
    """

    # Explicitly trapped people necessarily require help.
    if analysis.people_trapped:
        analysis.help_needed = True

    # Transportation or mobility assistance necessarily
    # represents an assistance need.
    if (
        analysis.transportation_needed
        or analysis.mobility_assistance_needed
    ):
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
ONLY when the report clearly describes flooding, floodwater,
rising water, inundation, or another clearly flood-related event.

"earthquake"
ONLY when the report clearly describes an earthquake,
earthquake shaking, earthquake-related structural damage,
or earthquake-related impact.

"unknown"
when the hazard cannot be determined safely from the text.

Do not classify structural damage as earthquake-related unless
the report clearly connects it to an earthquake or earthquake
context.


============================================================
FLOOD / ROUTE SIGNALS
============================================================

rising_water = true ONLY when the report indicates that:
- water is rising,
- floodwater levels are increasing,
- water is entering or spreading into an area,
- or equivalent directly supported evidence exists.

Do NOT set rising_water=true merely because floodwater exists
if the report does not indicate that the water level is rising.


blocked_road = true ONLY when the report indicates that:
- a road is blocked,
- a route cannot be used safely,
- vehicles cannot pass,
- floodwater prevents passage,
- debris prevents passage,
- or equivalent route obstruction is directly supported.


============================================================
EARTHQUAKE / DAMAGE SIGNALS
============================================================

building_damage = true ONLY when the report directly indicates
damage to a building or structure, such as:
- partial or complete collapse,
- major cracks,
- walls or ceilings falling,
- structural damage,
- a building becoming unsafe.

Do not infer building damage merely because an earthquake
occurred.


infrastructure_damage = true ONLY when the report directly
indicates damage to infrastructure such as:
- roads,
- bridges,
- utilities,
- electricity infrastructure,
- water infrastructure,
- communications infrastructure,
- or other public infrastructure.

Do not set infrastructure_damage=true merely because a route
is temporarily blocked unless actual infrastructure damage
is stated.


============================================================
HUMAN SAFETY SIGNALS
============================================================

people_trapped = true ONLY when the report directly indicates
that one or more people are:
- trapped,
- stuck inside a dangerous location,
- unable to leave because of collapse or obstruction,
- buried,
- isolated in a way that prevents safe exit.

Do NOT infer people_trapped merely because help is requested.


help_needed = true when the report explicitly indicates that:
- assistance is needed,
- emergency help is requested,
- people cannot safely manage the situation without help,
- or equivalent assistance need is clearly supported.


mobility_assistance_needed = true when the report clearly
indicates that a person may be physically unable to carry out
a required evacuation or safety action without assistance.

Examples include explicit mention of:
- wheelchair use,
- inability to walk,
- serious movement limitation,
- needing physical evacuation assistance.

Do NOT infer disability or mobility limitation without
supporting information in the report.


transportation_needed = true ONLY when the report explicitly
indicates:
- transportation is needed,
- a vehicle is needed,
- a ride is needed,
- evacuation transport is needed,
- or transportation is unavailable.

Do NOT set transportation_needed=true simply because:
- someone needs help,
- someone has limited mobility,
- a road is blocked.


============================================================
SEVERITY
============================================================

Choose severity using ONLY the situation described in the report.

Use "critical" when the report clearly describes an immediate
life-safety emergency, such as people trapped or another
directly stated severe threat to life.

Use "high" when the report clearly describes serious conditions
such as major structural damage, significant infrastructure
damage, dangerous rising water, or an unusable critical route.

Use "moderate" when the report describes a meaningful local
hazard or disruption that does not clearly indicate an
immediate life-threatening emergency.

Use "low" when the report describes limited impact or minor
conditions.

Do NOT increase severity using external knowledge or assumptions.


============================================================
ANALYSIS CONFIDENCE
============================================================

analysis_confidence represents ONLY how confident you are that
the report text was correctly interpreted.

It does NOT represent:
- probability that the event happened,
- verification of the reporter,
- scientific hazard confidence,
- risk probability.


============================================================
LANGUAGE AND SEMANTIC INTERPRETATION
============================================================

- The report may be written in any supported language or local
  dialect, including colloquial Arabic, Egyptian Arabic,
  Swahili, French, or informal English.

- Interpret the SEMANTIC MEANING of the report, not only exact
  keywords or formal wording.

- Colloquial wording counts as explicit evidence when its
  meaning is unambiguous.

- Internally understand or translate the user's wording before
  mapping it to the structured fields.

- Do NOT require the user to use formal phrases such as
  "transportation is needed".


Examples of equivalent explicit transportation requests:

"I need a car."
"I need a ride."
"محتاجة عربية"
"محتاج عربية"
"عايزين عربية تنقلنا"
"محتاجين مواصلات"

All of the examples above clearly indicate:

transportation_needed = true
help_needed = true

They do NOT by themselves establish:

hazard_type = flood
hazard_type = earthquake
people_trapped = true
mobility_assistance_needed = true

Do not infer a hazard merely from an assistance request.


============================================================
OUTPUT
============================================================

Return structured JSON matching the required schema.

Every boolean must reflect only what the report supports.

Never invent:
- trapped people,
- structural damage,
- rising water,
- blocked routes,
- disabilities,
- transportation needs,
- infrastructure damage,
- or emergency conditions.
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

    Returns:
        A tuple containing:
        - the structured CommunityReportAnalysis
        - the backend-controlled AnalysisSource

    OpenAI structured extraction is the only analysis path.

    IMPORTANT:
    The analysis source describes how the report was
    interpreted. It does NOT verify whether the report
    itself is true.

    There is intentionally NO deterministic fallback.
    """

    prompt = _build_prompt(
        report
    )

    analysis = generate_structured(
        instructions=(
            "You are MONJED's community report extraction "
            "component. Follow the supplied extraction "
            "instructions exactly. Return only structured "
            "JSON matching the provided schema."
        ),
        input_data=prompt,
        output_schema=CommunityReportAnalysis.model_json_schema(),
    )

    structured_analysis = (
        CommunityReportAnalysis.model_validate(
            analysis
        )
    )

    structured_analysis = _apply_consistency_guards(
        structured_analysis
    )

    return (
        structured_analysis,
        AnalysisSource.OPENAI,
    )