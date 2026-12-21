"""
MONJED AI - OpenAI Client

Centralized OpenAI client for MONJED AI services.

Provider:
    OpenAI

Model:
    GPT-5.6 Sol

Responsibilities:
    - Load OpenAI configuration from environment
    - Create the OpenAI client
    - Send structured-output requests
    - Normalize JSON schemas for OpenAI strict mode
    - Handle transient API failures
    - Return parsed JSON data

Important:
    This client does NOT calculate risk.
    This client does NOT make disaster decisions.
    This client does NOT modify backend-controlled values.
    This client does NOT contain provider fallbacks.
"""

import copy
import json
import os
import time
from typing import Any, Dict, Optional

from dotenv import load_dotenv
from openai import (
    APIConnectionError,
    APIStatusError,
    APITimeoutError,
    InternalServerError,
    OpenAI,
    RateLimitError,
)


# ============================================================
# ENVIRONMENT
# ============================================================

load_dotenv()


def _get_openai_api_key() -> str:
    return (os.getenv("OPENAI_API_KEY") or "").strip()


def _get_openai_model() -> str:
    return (os.getenv("OPENAI_MODEL") or "gpt-5.6-sol").strip() or "gpt-5.6-sol"


def _get_openai_timeout() -> float:
    raw = (os.getenv("OPENAI_TIMEOUT") or "60").strip()
    try:
        value = float(raw)
        return value if value > 0 else 60.0
    except ValueError:
        return 60.0


OPENAI_API_KEY = _get_openai_api_key()
OPENAI_MODEL = _get_openai_model()
OPENAI_TIMEOUT = _get_openai_timeout()


# ============================================================
# CLIENT
# ============================================================

_client: Optional[OpenAI] = None


def get_client() -> OpenAI:
    """
    Return the shared OpenAI client.

    The API key must be provided through the environment:

        OPENAI_API_KEY

    Returns:
        Configured OpenAI client.

    Raises:
        RuntimeError:
            If OPENAI_API_KEY is missing or invalid.
    """

    global _client

    if _client is not None:
        return _client

    api_key = _get_openai_api_key()
    if not api_key:
        raise RuntimeError(
            "OPENAI_API_KEY is not configured."
        )

    try:
        _client = OpenAI(
            api_key=api_key,
            timeout=_get_openai_timeout(),
            # MONJED owns retry policy explicitly below.
            max_retries=0,
        )

    except Exception as error:
        raise RuntimeError(
            "Failed to initialize the OpenAI client."
        ) from error

    return _client


# ============================================================
# OPENAI STRICT JSON SCHEMA NORMALIZATION
# ============================================================

def _normalize_openai_schema(
    schema: Dict[str, Any],
) -> Dict[str, Any]:
    """
    Normalize a JSON Schema for OpenAI Structured Outputs.

    OpenAI strict structured outputs require object schemas to:

        1. explicitly set additionalProperties to false
        2. list every property in required

    Pydantic schemas can contain default/optional fields and may
    omit these strict-mode requirements.

    This function recursively normalizes every object schema
    without changing the semantic field types.

    Optional values should already be represented by Pydantic
    as nullable schemas (for example anyOf [..., null]).
    """

    normalized = copy.deepcopy(schema)

    def visit(node: Any) -> None:
        if isinstance(node, dict):

            # ------------------------------------------------
            # Object schemas
            # ------------------------------------------------

            if node.get("type") == "object":

                properties = node.get(
                    "properties",
                    {},
                )

                if isinstance(properties, dict):

                    # OpenAI strict mode requires this.
                    node["additionalProperties"] = False

                    # Every property must be required.
                    #
                    # Optional semantics are preserved through
                    # nullable types such as:
                    #
                    # anyOf: [
                    #     {...},
                    #     {"type": "null"}
                    # ]
                    #
                    # Therefore "required" does NOT mean that
                    # the value cannot be null.
                    node["required"] = list(
                        properties.keys()
                    )

                    # Recursively normalize nested properties.
                    for property_schema in properties.values():
                        visit(property_schema)

            # ------------------------------------------------
            # Recursively inspect all nested schema branches.
            # ------------------------------------------------

            for value in node.values():
                if isinstance(value, (dict, list)):
                    visit(value)

        elif isinstance(node, list):

            for item in node:
                visit(item)

    visit(normalized)

    return normalized


# ============================================================
# VALIDATION HELPERS
# ============================================================

def _validate_generation_inputs(
    *,
    instructions: str,
    input_data: str,
    output_schema: Dict[str, Any],
    max_retries: int,
) -> None:
    """
    Validate inputs before making an OpenAI request.

    This prevents invalid local configuration from being
    retried as if it were a temporary API failure.
    """

    if not isinstance(instructions, str):
        raise TypeError(
            "instructions must be a string."
        )

    if not instructions.strip():
        raise ValueError(
            "instructions must not be empty."
        )

    if not isinstance(input_data, str):
        raise TypeError(
            "input_data must be a string."
        )

    if not input_data.strip():
        raise ValueError(
            "input_data must not be empty."
        )

    if not isinstance(output_schema, dict):
        raise TypeError(
            "output_schema must be a dictionary."
        )

    if not output_schema:
        raise ValueError(
            "output_schema must not be empty."
        )

    if not isinstance(max_retries, int):
        raise TypeError(
            "max_retries must be an integer."
        )

    if max_retries < 1:
        raise ValueError(
            "max_retries must be at least 1."
        )

    if max_retries > 5:
        raise ValueError(
            "max_retries must not exceed 5."
        )


# ============================================================
# RETRY POLICY
# ============================================================

def _is_retryable_error(
    error: Exception,
) -> bool:
    """
    Determine whether an OpenAI failure is transient and safe
    to retry.

    Retryable:
        - APIConnectionError
        - APITimeoutError
        - RateLimitError
        - InternalServerError
        - APIStatusError with HTTP 408 or 409

    Non-retryable:
        - Authentication failures
        - Permission failures
        - Bad requests
        - Invalid requests
        - Other 4xx errors
        - Local/programming errors
    """

    if isinstance(
        error,
        (
            APIConnectionError,
            APITimeoutError,
            RateLimitError,
            InternalServerError,
        ),
    ):
        return True

    if isinstance(
        error,
        APIStatusError,
    ):
        return error.status_code in {
            408,
            409,
        }

    return False


def _retry_delay(
    attempt: int,
) -> float:
    """
    Return exponential backoff delay in seconds.

    Attempt 0 -> 1 second
    Attempt 1 -> 2 seconds
    Attempt 2 -> 4 seconds
    """

    return float(
        min(
            2 ** attempt,
            8,
        )
    )


# ============================================================
# STRUCTURED GENERATION
# ============================================================

def generate_structured(
    *,
    instructions: str,
    input_data: str,
    output_schema: Dict[str, Any],
    max_retries: int = 3,
) -> Dict[str, Any]:
    """
    Generate a structured JSON response using GPT-5.6 Sol.

    The supplied schema is normalized automatically for
    OpenAI Structured Outputs strict mode.

    Args:
        instructions:
            System-level instructions describing the AI role.

        input_data:
            Approved data/context sent to the model.

        output_schema:
            JSON Schema defining the required output structure.

        max_retries:
            Maximum number of request attempts.

    Returns:
        Parsed JSON dictionary.

    Raises:
        RuntimeError:
            If OpenAI is unavailable or returns invalid output.

        TypeError / ValueError:
            If local inputs are invalid.
    """

    _validate_generation_inputs(
        instructions=instructions,
        input_data=input_data,
        output_schema=output_schema,
        max_retries=max_retries,
    )

    # ========================================================
    # NORMALIZE SCHEMA FOR OPENAI STRICT MODE
    # ========================================================

    strict_schema = _normalize_openai_schema(
        output_schema
    )

    client = get_client()

    last_error: Optional[Exception] = None

    for attempt in range(max_retries):

        try:

            response = client.responses.create(
                model=_get_openai_model(),

                instructions=instructions,

                input=input_data,

                text={
                    "format": {
                        "type": "json_schema",
                        "name": "monjed_ai_output",
                        "strict": True,
                        "schema": strict_schema,
                    }
                },
            )

            output_text = response.output_text

            if not output_text:
                raise RuntimeError(
                    "OpenAI returned an empty response."
                )

            try:

                parsed = json.loads(
                    output_text
                )

            except json.JSONDecodeError as error:

                raise RuntimeError(
                    "OpenAI returned invalid JSON."
                ) from error

            if not isinstance(
                parsed,
                dict,
            ):

                raise RuntimeError(
                    "OpenAI structured output must be a JSON object."
                )

            return parsed

        except Exception as error:

            last_error = error

            if not _is_retryable_error(
                error
            ):
                raise RuntimeError(
                    "OpenAI request failed: "
                    f"{error}"
                ) from error

            if attempt < max_retries - 1:

                time.sleep(
                    _retry_delay(attempt)
                )

                continue

            break

    raise RuntimeError(
        "OpenAI request failed after "
        f"{max_retries} attempts: "
        f"{last_error}"
    )