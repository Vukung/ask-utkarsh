"""Ask Utkarsh API: validate, add the system prompt, call Groq, stream back."""

import logging
import time

import groq
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import ValidationError

from . import config, llm
from .schemas import ChatRequest

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s %(message)s")
log = logging.getLogger("ask_utkarsh")

app = FastAPI(title="Ask Utkarsh API", docs_url=None, redoc_url=None, openapi_url=None)


def error(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(status_code=status, content={"error": code, "message": message})


def busy() -> JSONResponse:
    # The browser shows its own friendly message with resume and email links.
    return error(503, "busy", "The assistant is busy right now.")


@app.get("/api/health")
def health() -> dict:
    return {
        "status": "ok",
        "model": config.groq_model(),
        "groq_key_configured": config.groq_api_key() is not None,
    }


@app.post("/api/chat")
async def chat(request: Request):
    declared = request.headers.get("content-length")
    if declared is not None and declared.isdigit() and int(declared) > config.MAX_BODY_BYTES:
        return error(413, "too_large", "Request is too large.")
    raw = await request.body()
    if len(raw) > config.MAX_BODY_BYTES:
        return error(413, "too_large", "Request is too large.")

    try:
        body = ChatRequest.model_validate_json(raw)
    except ValidationError as exc:
        # Return the rule that failed, never the submitted text.
        reasons = sorted({e["msg"] for e in exc.errors(include_input=False)})
        return error(422, "invalid_request", "; ".join(reasons)[:300])

    client = llm.get_client()
    if client is None:
        log.error("chat status=no_api_key")
        return busy()

    started = time.perf_counter()
    try:
        stream = llm.open_stream(client, body.recent())
    except groq.RateLimitError:
        log.warning("chat status=groq_rate_limited")
        return busy()
    except groq.APIStatusError as exc:
        log.error("chat status=groq_error http=%s", exc.status_code)
        return busy()
    except groq.APIError as exc:
        log.error("chat status=groq_unreachable type=%s", type(exc).__name__)
        return busy()

    return StreamingResponse(
        llm.relay(stream, started),
        media_type="text/plain; charset=utf-8",
        headers={"Cache-Control": "no-store, no-transform", "X-Accel-Buffering": "no"},
    )
