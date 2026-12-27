# Twiggy Genie

A solo food-ordering application: a commerce service, an authenticated remote MCP endpoint and a web agent using the same tool dispatcher. Built with Node.js 22.16+, native HTTP, SQLite and a dependency-free browser UI. The dataset IDs are preserved. No paid service is required for the deterministic local agent; configure Groq for LLM-driven tool calling.

## Run locally

1. Install Node.js 22.16 or newer. From the repository root run `cp .env.example .env` (PowerShell: `Copy-Item .env.example .env`).
2. Optionally set `GROQ_API_KEY` and `GROQ_MODEL` in `.env`. Without a key, the limited deterministic fallback handles the sample-style requests. With a key, Genie uses Groq tool calling. Never commit the key.
3. `npm start`, then open http://localhost:3000. Sign up with a city, diet, allergens, address and budget. Use the chat, inspect tool traces, and confirm the displayed cart with yes. No npm install is needed.
4. `npm test` runs unit/integration-style service tests. `npm run eval` runs all 40 supplied intents end-to-end through the agent and writes `eval-results.json`. Use `DB_PATH=:memory:` for isolated test runs (PowerShell: `$env:DB_PATH=':memory:'`).

## Evaluation token and MCP

```sh
curl -X POST http://localhost:3000/api/eval/token \
 -H 'Content-Type: application/json' \
 -d '{"diet":"veg","allergens":["peanut"],"city":"Delhi","budget":500}'
```

The response is `{"token":"..."}`. Each call creates a fresh user and cart. Supported diets: `veg`, `jain`, `eggetarian`, `nonveg`. The same token works as `Authorization: Bearer <token>` on `/mcp` and the commerce endpoints. Replace localhost with the deployed origin for remote testing.

The MCP endpoint implements stateless JSON-RPC over Streamable HTTP (POST, JSON responses; GET returns 405). Configure your MCP client or Inspector with the URL `https://YOUR_HOST/mcp` and an Authorization bearer header. Clients must support remote Streamable HTTP and custom headers. Initialize, list tools, then call `search_restaurants`, `get_menu`, `add_to_cart`, `view_cart`, `preview_order`, `place_order`, `track_order`, `cancel_order`. Tool input and output schemas are returned by `tools/list`. Tool results include JSON text and structured content. No external MCP client has been verified in this environment; verify one before submission.

Example request:

```sh
curl -X POST http://localhost:3000/mcp -H 'Content-Type: application/json' \
 -H 'Accept: application/json, text/event-stream' -H 'Authorization: Bearer YOUR_TOKEN' \
 -d '{"jsonrpc":"2.0","id":1,"method":"tools/list"}'
```

`preview_order` returns an expiring, user-owned confirmation ID. `place_order` requires that ID; a cart edit invalidates it, and successful placement consumes it. For totals over ₹2,000 or the profile budget, the client must explicitly set `confirm_over_2000` or `confirm_over_budget` respectively after asking the user. In the web agent, the model cannot call `place_order`; a separate server-side handler accepts an explicit yes only after a preview. The MCP server cannot independently verify a human's consent: the external client must obtain it.

## Commerce and agent API

- `POST /api/signup` with `{email,password,profile:{city,diet,allergens,budget,address}}`; `POST /api/login` with `{email,password}`.
- `GET /api/profile`, `PUT /api/profile` (full profile; clears cart and invalidates previews).
- `POST /api/commerce/:toolName` with the corresponding MCP tool arguments, bearer token required.
- `GET /api/cart`, `POST /api/cart/clear`.
- `POST /api/chat` with `{message}` returns SSE events: tool, reply, done, error. Tool traces and final reply are streamed as events; the LLM response itself is not token-streamed.
- `GET /api/history` returns chat history; `GET /health` returns health status.

Search filters apply to eligible dishes in the user's city. ETA is prep minutes plus Haversine distance at an assumed 20 km/h, rounded up. Supply optional numeric `lat` and `lng` in the profile for actual delivery coordinates; without them, the city restaurant centroid is used as an approximation. The UI currently collects address text but not coordinates; the profile API accepts coordinates. The dataset is simulated and allergen information is not a real-world food safety guarantee.

Cart supports `mode: add | set | remove | clear` via `add_to_cart`; `dish_id` is required except for clear. One restaurant per cart. Orders advance on elapsed time when tracked: PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED, one step every 15 seconds. Cancellation is allowed before PREPARING.

## Evaluation

Run `npm run eval` with no key for the deterministic fallback or with `GROQ_API_KEY` exported for the LLM agent. Results are in `eval-results.json`; the checked-in report is the deterministic fallback run, not a Groq run. The evaluator checks profile diet/allergens, requested maximum totals and selected expected behavior. It is a lightweight proxy, not a semantic judge of every intent or a replacement for hidden tests. A no-match request can fail the confirmation expectation even when the requested dish is absent. Tool calls and latency are measured locally; LLM cost is not calculated (token usage is recorded). No external model calls occur in fallback mode.

## Deployment

Deploy as a **single Node service with a persistent disk** (e.g. Render paid instance with disk). Set `PORT` as supplied by host, `DB_PATH` to an absolute path on the mounted disk (e.g. `/var/data/twiggy.sqlite`), `GROQ_API_KEY` and optionally `GROQ_MODEL`. Start command: `npm start`. Use HTTPS. The service seeds its read-only catalogue from committed JSON at startup; users and orders persist in SQLite. Do not use an ephemeral filesystem or multiple replicas. Ensure the disk directory is writable. Keep the service running through 31 January. Test `/health`, signup, token issuance, `/mcp` and the chat on the public URL. Set `ALLOWED_ORIGINS` to a comma-separated list if your browser-based MCP client uses a different origin. Server-side MCP clients without an Origin header can connect directly.

## Limitations

- The fallback is a narrow rule-based agent, not a general language model; LLM mode is recommended for the live walkthrough. Multi-turn edits in fallback support “make it two” for a single cart item; richer edits rely on LLM mode.
- No geocoding: provide coordinates via profile API for precise ETA. No payment processing, real delivery, push tracking or voice.
- The evaluation token endpoint is intentionally public for the challenge; add rate limits and abuse controls before production use. This is a demo, not a production food platform.
- MCP protocol is implemented directly without an external SDK; validate with a real MCP client before submission.

See [ARCHITECTURE.md](ARCHITECTURE.md) for design and walkthrough notes.

### Recorded baseline (local, deterministic)

- Service tests: 5 passed, 0 failed.
- Intent evaluation: 38/40 passed the implemented checks; 0 detected constraint violations; 4.67 average tool calls. Latency is recorded per run in `eval-results.json`; no model cost in fallback mode.
- Cases 15 and 29 failed the expected confirmation check because no exact chicken biryani match was found in the requested cities. The agent asked to adjust rather than inventing a dish. These results are not a claim of 95% full semantic task success.
- Local HTTP smoke test: token issuance, MCP initialize, eight-tool listing and chat preview succeeded. External MCP client and deployed LLM mode remain to be verified.
