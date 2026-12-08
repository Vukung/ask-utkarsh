# Ask Utkarsh

A chat assistant that answers recruiters' questions about Utkarsh Shirbhate's projects, skills and experience, so they don't have to scroll through a portfolio to find what they need.

It is clearly labelled as an AI assistant, speaks about Utkarsh in the third person, and uses only the facts in [`backend/profile.md`](backend/profile.md).

## What it does

- Full-page chat with streamed replies, a stop button, new chat, and four one-click starter questions
- Resume, email, LinkedIn, GitHub and portfolio links stay visible in the header, so visitors who never type still find them
- Redirects salary, notice period and offer questions to email, and declines anything unrelated to Utkarsh's professional background
- Falls back to a resume and email message if the model is busy or rate limited
- Matches the portfolio's look (Geist fonts, same palette) and follows the visitor's light or dark setting
- `/embed` is a compact version of the chat for the portfolio's iframe panel. Only the portfolio's addresses can embed it

## Architecture

```
Browser
   /         full-page chat
   /embed    compact chat inside the portfolio's iframe
   |
   |  POST /api/chat  { messages: [...last 10 turns] }
   |  <- plain text, streamed
   v
FastAPI (Python)
   validate -> add system prompt + profile.md -> Groq (openai/gpt-oss-120b) -> stream back
```

One Vercel project runs both parts with [Vercel Services](https://vercel.com/docs/services). [`vercel.json`](vercel.json) sends `/api/*` to the FastAPI service and everything else to Next.js. Both are served from the same domain, so the browser needs no CORS setup.

```
backend/
  app/main.py        routes, request size check, error handling
  app/schemas.py     Pydantic validation (roles, lengths, history)
  app/prompt.py      system prompt rules + profile.md
  app/llm.py         Groq call, streaming relay, token logging
  app/config.py      every limit in one place
  profile.md         the only source of facts
  scripts/           runs the question table against the real model
  tests/             Pytest, Groq mocked
frontend/
  app/               layout, full page, /embed, global styles
  components/        Header, Chat, Markdown, BusyNotice, Icons
  lib/site.ts        links, starter questions, limits
vercel.json          two services and routing
```

## Design choices

**Embedding limited to the portfolio.** [`frontend/next.config.ts`](frontend/next.config.ts) sends a `Content-Security-Policy: frame-ancestors` header. Every page sends `frame-ancestors 'none'`, so no other site can frame it, which prevents clickjacking. `/embed` overrides that and allows only the portfolio's three addresses: vukung.me, its vercel.app address and utkarshs.is-a.dev. The older `X-Frame-Options` header is not used, because it cannot allow a list of sites. The chat and its API share one origin, so the iframe needs no CORS setup.

**The whole profile goes in the system prompt, with no RAG.** The rules and profile together are about 2,600 tokens. A vector database would add moving parts and could miss facts on retrieval, while the entire profile fits easily in the model's 131K context. Every answer can draw on every fact.

**Groq with `openai/gpt-oss-120b`.** Groq is fast and has a free tier. Groq retired the Llama 3.x models in August 2026 and named gpt-oss-120b as the replacement. It is a production model, and Groq caches repeated prompt prefixes for it automatically. Cached tokens don't count toward Groq's rate limits. The system prompt is identical on every request so it can be cached, though Groq does not guarantee a cache hit. The model can be changed with the `GROQ_MODEL` environment variable.

**Medium reasoning, hidden.** gpt-oss thinks before it answers, and those reasoning tokens count toward the limits. A test of 20 answers compared `low` and `medium`:
- Medium used about 115 reasoning tokens per answer against about 20 for low, about 3% more tokens per question in total.
- Reply time was about the same.
- Medium added somewhat fewer details that are not in the profile.

The extra accuracy was worth the small cost. `include_reasoning=False` keeps the reasoning text out of the reply.

**Temperature 0.2.** Answers should be factual and consistent. A low temperature makes the model more likely to repeat numbers exactly as written, such as CGPA 8.98.

**FastAPI between the browser and Groq.** The Groq key stays on the server. The server alone decides the system prompt, and it rejects any `system` message from the browser. Pydantic enforces every limit before anything reaches Groq.

**No database, no login.** The browser keeps the conversation and sends the last 10 messages with each request. The server stores nothing and logs no message text, only status, timing and token counts.

**Plain text streaming.** FastAPI's `StreamingResponse` sends text as Groq produces it. The browser reads it with `fetch` and a stream reader, and Stop cancels the request with an `AbortController`. This is simpler than server-sent events and works through Vercel's routing.

**Errors are checked before streaming starts.** The Groq call opens before the response begins, so a bad key, 429 or outage returns a clean 503. The browser then shows the busy message with resume and email links. If Groq fails partway through a reply, the server adds a short note to the end instead.

**Safe markdown.** Replies are rendered with `react-markdown`, without raw HTML support, so HTML in a reply shows as plain text. Its default URL filter blocks `javascript:` links. Links open in a new tab with `rel="noopener noreferrer nofollow"`, and images are dropped.

**Accuracy rules added to the prompt.** The first real-model run invented details: where code lived for projects with no link, extra engineering methods, and a "well-qualified" verdict. An ACCURACY section after the original rules now limits answers to details and links written in the profile, asks for evidence instead of verdicts on fit, and asks for "Feb 2026 to Jun 2026" date ranges.

**Text cleanup on the server.** gpt-oss tends to use en dashes as em dashes, add citation markers such as `【Profile】`, and use non-breaking hyphens and narrow spaces. The server fixes these as text streams out:
- date-range dashes become "to"
- spaced dashes become colons, and other dashes become commas
- citation markers are removed
- odd hyphens and spaces become plain ones

It holds back the last 24 characters of the stream until more text arrives, so a pattern split across two chunks is still caught. A test checks every chunk size.

## Limits

| Limit | Value | Where |
|---|---|---|
| Characters per visitor message | 1,000 | `backend/app/config.py`, textarea `maxLength` |
| Characters per earlier assistant reply | 4,000 | `backend/app/config.py` |
| Messages sent to the model | last 10, always starting with a user turn | both sides |
| Request body | 32 KB | `backend/app/main.py` |
| Reply length | 1,000 completion tokens, including reasoning | `backend/app/config.py` |
| Groq timeout | 30 s, no automatic retries | `backend/app/config.py` |
| Requests per visitor | 15 per 10 minutes per IP (Vercel firewall rule, set up after deploy) | Vercel dashboard |

### Rate limits and capacity

Measured with `scripts/ask_questions.py` over 15 real calls (December 2026):
- The system prompt and profile come to about 2,630 tokens.
- A single question costs about 2,670 prompt tokens and about 125 reply tokens at low reasoning. Medium reasoning adds about 100 more.
- A follow-up deep in a conversation costs about 3,500 tokens.
- Replies take 0.7 to 3 seconds once Groq is warm.

Groq's prompt cache is not guaranteed. In one run it covered 2,304 of the prompt tokens on about half the calls, and in a run straight after the prompt changed it covered almost none. Cached tokens don't count toward the limits.

Groq's free-tier limits for gpt-oss-120b: 30 requests/minute, 1,000 requests/day, 8,000 tokens/minute and 200,000 tokens/day.

| | Tokens counted per question | Questions per minute | Questions per day |
|---|---|---|---|
| Cache cold | about 2,500 to 2,800 | about 3 | about 75 |
| Cache warm on half the calls (measured) | about 1,600 on average | about 5 | about 125 |

As the brief predicted, the 8,000 tokens/minute limit runs out long before the 30 requests/minute limit. That is enough for a portfolio. A burst of visitors, or a busy day, will see the busy message with the resume and email links. A paid Groq tier, or shrinking the profile, would raise these numbers.

Per-visitor limiting uses Vercel's firewall instead of in-memory counters, because serverless instances don't share memory. The Hobby plan includes one rate limit rule per project.

## Local setup

Requirements: Node.js 20+, Python 3.12+, [uv](https://docs.astral.sh/uv/).

1. Create `.env.local` in the repo root and add your key (never commit it):

   ```
   GROQ_API_KEY=your_key_here
   GROQ_MODEL=openai/gpt-oss-120b
   ```

2. Start the API:

   ```
   cd backend
   uv sync
   uv run --env-file ../.env.local uvicorn app.main:app --port 8000
   ```

3. Start the site in a second terminal:

   ```
   cd frontend
   npm install
   npm run dev
   ```

4. Open http://localhost:3000. In development, Next.js forwards `/api/*` to `http://127.0.0.1:8000`. Set `LOCAL_API_URL` to use another address.

With the Vercel CLI installed, `vercel dev --local` from the repo root runs both services together instead.

## Tests

```
cd backend
uv run pytest
```

55 tests with Groq mocked. They cover:
- role filtering, length and history limits, and request size
- missing key, and Groq failures: 429, bad key, server error, timeout and lost connection
- failure partway through a reply, and streaming order
- text cleanup, including every chunk size
- model settings
- that logs never contain message text

To check answers against the real model:

```
cd backend
uv run --env-file ../.env.local python -m scripts.ask_questions --out answers.md
```

## Deployment

1. Import the repo into Vercel with the Root Directory left at the repo root, and set the framework preset to **Services**.
2. Add `GROQ_API_KEY` and `GROQ_MODEL` under Project Settings > Environment Variables.
3. After the first deploy, add a firewall rate limit rule: path starts with `/api/chat`, 15 requests per 10 minutes, keyed by IP, action 429.

Vercel Services is in beta. If its configuration changes, see the [Services docs](https://vercel.com/docs/services).
