"""Limits and settings. Kept in one place so they are easy to explain and tune."""

import os

DEFAULT_MODEL = "openai/gpt-oss-120b"

# Request limits
MAX_USER_CHARS = 1_000  # per visitor message
MAX_ASSISTANT_CHARS = 4_000  # per earlier assistant reply sent back as history
MAX_HISTORY = 10  # only the most recent messages go to the model
MAX_MESSAGES_ACCEPTED = 40  # anything longer is not a real browser request
MAX_BODY_BYTES = 32 * 1024

# Model settings
TEMPERATURE = 0.2
# Includes gpt-oss reasoning tokens, so it sits above the ~120 word target.
MAX_COMPLETION_TOKENS = 800
REASONING_EFFORT = "low"
GROQ_TIMEOUT_SECONDS = 30.0

EMAIL = "UtkarshShirbhate1311@gmail.com"
RESUME_URL = (
    "https://utkarsh-shirbhate-portfolio-website.vercel.app/"
    "Utkarsh%20Shirbhate%20Resume.pdf"
)


def groq_api_key() -> str | None:
    key = os.environ.get("GROQ_API_KEY", "").strip()
    return key or None


def groq_model() -> str:
    return os.environ.get("GROQ_MODEL", "").strip() or DEFAULT_MODEL
