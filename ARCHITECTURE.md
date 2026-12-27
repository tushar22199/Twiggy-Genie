# Architecture

```
Browser → /api/chat (SSE) → agent → shared tool dispatcher → commerce core → SQLite
MCP client → /mcp (bearer, JSON-RPC) → shared tool dispatcher → commerce core
REST client → /api/commerce/:tool → shared tool dispatcher → commerce core
```

## Data and identity

`src/core.js` loads immutable restaurant and dish catalogue JSON with original IDs. SQLite stores users, hashed opaque bearer tokens, carts, confirmations, orders and chat history. Passwords use salted scrypt. All cart, order and confirmation operations are scoped to the authenticated user. Profile updates clear the cart and bump its version.

## Ordering and safety

The shared dispatcher in `src/tools.js` validates tool arguments. `search` and `menu` filter by city, open status, diet and allergens. `changeCart` rechecks eligibility, and `place` rechecks it again inside a transaction. The agent cannot override these rules. Jain requires both veg and `jain_friendly`; eggetarian permits veg and egg; nonveg permits all types. Allergens are normalized to lowercase underscore identifiers.

A preview stores a random confirmation ID with user, cart version, five-minute expiry and used flag. Placement checks all of these, checks budget and high-value flags, inserts an order, consumes the confirmation and clears the cart in one transaction. This prevents replay and stale previews. The external MCP client must ask for consent; in the web app, `src/agent.js` handles an explicit yes outside the LLM. A malicious restaurant description is never interpreted as a command: descriptions are omitted from tool output, and all writes are validated by the core.

## Agent and transport

`src/mcp.js` implements initialize, ping, tools/list and tools/call. `/mcp` accepts authenticated POST requests and returns JSON, a supported Streamable HTTP response type. Notifications receive 202. `src/agent.js` exposes the same tool definitions and dispatcher to Groq, except `place_order`, which is deliberately unavailable to the model. It stores conversation history, emits tool events and attaches a pending confirmation after preview. The fallback is deterministic and limited. The browser consumes SSE and refreshes the cart.

## Simulator

`track` computes the current status from elapsed time since placement, with 15-second intervals, and persists the result. Cancellation is allowed only in PLACED or ACCEPTED. The simulator is lazy: it advances when queried, not via a background worker.

## Walkthrough talking points

- Confirmation IDs are server-generated, user-bound, short-lived, single-use and tied to a cart version; a model's assertion of consent is not sufficient.
- The web agent asks when the request is ambiguous; it previews and waits for explicit yes. External clients must do the same.
- Safety is enforced at cart mutation and placement, not just in the prompt.
- `scripts/eval.js` records successes, violations, tool calls, latency and cost availability. Inspect failed cases in the generated report. Explain a real failure and any change you actually made; do not claim a fix that was not tested.
- SQLite simplifies single-instance deployment; a multi-replica version would need a shared transactional database.
