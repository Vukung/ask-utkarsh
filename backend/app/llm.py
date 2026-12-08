"""Groq calls. The API key never leaves the server."""

import logging
import re
import time
from collections.abc import Iterator

from groq import Groq

from . import config
from .prompt import system_prompt

log = logging.getLogger("ask_utkarsh")

# Backstop for the style rules in case the model slips:
# - date ranges with an en/em dash become "to"
# - a spaced en/em dash becomes a colon, any other one a comma
# - citation markers like 【Profile】 are removed
_MONTH = r"(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*"
# Consumes the token after the dash (no lookahead) so a match is self-contained
# and StreamCleaner can clean each emitted piece on its own.
_DATE_RANGE = re.compile(rf"(\b\d{{4}}|\b{_MONTH})\s*[–—]\s*(\d|{_MONTH}\b)")
_SPACED_DASH = re.compile(r"\s+[–—]\s+")
_DASH = re.compile(r"\s*[–—]\s*")
_CITATION = re.compile(r"\s?【[^】]{0,120}】")
_ANY_PATTERN = re.compile(
    f"{_DATE_RANGE.pattern}|{_DASH.pattern}|{_CITATION.pattern}"
)
# Characters that look normal but break copy, paste and search.
_PLAIN = str.maketrans(
    {"‑": "-", "‐": "-", " ": " ", " ": " ", " ": " "}
)
# Longest pattern a chunk boundary could split, excluding citations.
_HOLD_BACK = 24

MID_STREAM_NOTE = (
    "\n\n_The assistant was interrupted. You can see Utkarsh's resume or email "
    f"him directly at {config.EMAIL}._"
)


def get_client() -> Groq | None:
    key = config.groq_api_key()
    if key is None:
        return None
    # No automatic retries: if Groq is busy, the visitor sees the fallback at once.
    return Groq(api_key=key, timeout=config.GROQ_TIMEOUT_SECONDS, max_retries=0)


def clean(text: str) -> str:
    text = _CITATION.sub("", text.translate(_PLAIN))
    text = _DATE_RANGE.sub(r"\1 to \2", text)
    # A spaced dash is almost always a label separator ("**Problem** - ...").
    text = _SPACED_DASH.sub(": ", text)
    return _DASH.sub(", ", text)


class StreamCleaner:
    """Applies clean() to streamed text without missing a pattern split across
    chunks. Holds back the last few characters until more text arrives."""

    def __init__(self) -> None:
        self._buf = ""

    def feed(self, text: str) -> str:
        self._buf += text
        cut = len(self._buf) - _HOLD_BACK
        if cut <= 0:
            return ""
        for m in _ANY_PATTERN.finditer(self._buf):
            if m.start() < cut < m.end():
                cut = m.start()
        open_citation = self._buf.rfind("【", 0, cut)
        if open_citation != -1 and "】" not in self._buf[open_citation:]:
            cut = open_citation
        out, self._buf = self._buf[:cut], self._buf[cut:]
        return clean(out)

    def flush(self) -> str:
        out, self._buf = self._buf, ""
        return clean(out)


def open_stream(client: Groq, history: list[dict[str, str]]):
    """Start the Groq stream. Errors here (bad key, 429, outage) raise before
    any reply bytes are sent, so the API can still return a clean error code."""
    messages = [{"role": "system", "content": system_prompt()}, *history]
    return client.chat.completions.create(
        model=config.groq_model(),
        messages=messages,
        temperature=config.TEMPERATURE,
        max_completion_tokens=config.MAX_COMPLETION_TOKENS,
        reasoning_effort=config.REASONING_EFFORT,
        include_reasoning=False,
        stream=True,
    )


def relay(stream, started: float) -> Iterator[str]:
    """Yield reply text as it arrives. Logs token counts, never message text."""
    usage = None
    status = "ok"
    cleaner = StreamCleaner()
    try:
        for chunk in stream:
            x_groq = getattr(chunk, "x_groq", None)
            if x_groq is not None and getattr(x_groq, "usage", None) is not None:
                usage = x_groq.usage
            if getattr(chunk, "usage", None) is not None:
                usage = chunk.usage
            if not chunk.choices:
                continue
            text = chunk.choices[0].delta.content
            if text:
                out = cleaner.feed(text)
                if out:
                    yield out
        tail = cleaner.flush()
        if tail:
            yield tail
    except Exception as exc:  # noqa: BLE001 - any failure mid-stream gets the same note
        status = f"interrupted:{type(exc).__name__}"
        tail = cleaner.flush()
        if tail:
            yield tail
        yield MID_STREAM_NOTE
    finally:
        _log_usage(status, usage, started)


def _log_usage(status: str, usage, started: float) -> None:
    ms = int((time.perf_counter() - started) * 1000)
    if usage is None:
        log.info("chat status=%s ms=%d", status, ms)
        return
    cached = getattr(getattr(usage, "prompt_tokens_details", None), "cached_tokens", 0) or 0
    reasoning = (
        getattr(getattr(usage, "completion_tokens_details", None), "reasoning_tokens", 0)
        or 0
    )
    log.info(
        "chat status=%s ms=%d prompt_tokens=%d cached_tokens=%d completion_tokens=%d "
        "reasoning_tokens=%d total_tokens=%d",
        status,
        ms,
        usage.prompt_tokens,
        cached,
        usage.completion_tokens,
        reasoning,
        usage.total_tokens,
    )
