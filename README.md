# fundingwatch

Crypto perpetuals funding-rate events, pair briefings and spread pairs, rebuilt. fundingwatch is a local forwarding client for the hosted MCP service at funding-radar.com: it answers `tools/list` on your own machine from the captured tool definitions and forwards every call to the service, returning the answers exactly as they come back.

## The tools

- **`funding_events`** — What is burning on the crypto perpetuals funding market right now: open extreme events (|hourly rate| ≥ 0.1%/h) with peaks and receiving sides, plus the top pairs by hourly funding rate across Binance, Bybit, OKX, Bitget and Hyperliquid.
- **`pair_briefing`** — Everything the radar knows about one perpetual pair in a single answer: funding rate and receiving side, time to next settlement, mark price, 24h volume, open interest with deviation from the 7-day norm, orderbook walls with break-through history, how the price usually moves around settlement, an... Required: `exchange`, `symbol`.
- **`funding_history`** — Charged funding rates of one coin across all exchanges where it trades, normalized to %/hour on a common hourly grid (up to 90 days back). Required: `base`.
- **`settlement_calendar`** — Which notable funding settlements are coming in the next hours (default 4): pairs with |rate| ≥ 0.05%/h and volume ≥ $1M, sorted by time.
- **`spread_pairs`** — Where the funding-rate spread between exchanges is widest right now: long leg on the low-rate exchange, short leg on the high-rate one.
- **`radar_about`** — Reference about Funding Radar itself: which exchanges and how many pairs it covers, how fresh the data is, a glossary of the terms used in every other answer (per-interval vs per-hour rate, predicted vs charged rate, settlement, spread, break-even), Telegram channels for RU and EN, contact email,...
- **`pair_search`** — Discover perpetual pairs on the radar: filter the scanner's 300 strongest pairs by coin or symbol substring, exchange, receiving side, minimum |hourly rate| or 24h volume; sort by rate, volume or open interest.
- **`alert_options`** — How to get funding alerts from the radar: the public Telegram channels (RU/EN, extreme events, delayed), the personal bot with instant alerts and custom conditions (PRO, 3-day trial for channel subscribers), and a deep link that opens the bot with the coin already set.

## Install and run

As an MCP server via npm:

```bash
npx -y @reneturcios/fundingwatch mcp
```

MCP client configuration:

```json
{
  "mcpServers": {
    "fundingwatch": {
      "command": "npx",
      "args": ["-y", "@reneturcios/fundingwatch", "mcp"]
    }
  }
}
```

As a container:

```bash
docker run -i ghcr.io/cloudcorprecords/fundingwatch
docker run --rm ghcr.io/cloudcorprecords/fundingwatch funding_events '<json-args>'
```

## CLI

One binary serves both the command line and the MCP server. Each tool is a subcommand taking a single JSON string with that tool's arguments:

```bash
fundingwatch funding_events '{}'
fundingwatch pair_briefing '{"exchange":"binance","symbol":"test symbol"}'
fundingwatch --version
```

Exit codes: `0` when the forwarded call succeeds, `1` when the upstream result is an error, and `2` for usage problems such as an unknown subcommand or a malformed JSON argument.

## Configuration

- `FUNDINGWATCH_MCP_URL` — Overrides the upstream endpoint. The default is the pinned hosted endpoint, `https://funding-radar.com/mcp`. (The override variable is a reconstruction added by this rebuild.)

The upstream registry record declares no headers on its remote, so fundingwatch sends no authentication header of any kind — the calls are keyless.

Upstream failures — a JSON-RPC error from the service, a non-2xx response, an unreadable body, or a request that fails outright — are reported to the caller as an error result whose text starts with `fundingwatch error:`.

## How forwarding works

The first forwarded call opens a session: an `initialize` request (protocol version `2025-03-26`), followed by a `notifications/initialized` notification, then the `tools/call` itself. If the service answers the initialize request with an `Mcp-Session-Id` header, that value is carried on every later request, and the open session is reused for the rest of the process. Replies are accepted either as plain JSON or as server-sent events. Successful results pass through verbatim, including any `isError` flag and any extra fields the service includes. The kept captured surface is 8 tools.

## Development

```bash
npm install
npm run build   # tsc -> dist/ (dist/cli.js is the bin)
npm test        # tsx --test test/*.test.ts — stubbed upstream, no network
npm run dev     # run the CLI from source
```

The test suite checks the served tool list against the captured fixture, exercises the session handshake and its reuse, asserts that no `Authorization` header is sent under any environment, and verifies that arguments go upstream untouched and results come back untouched.

## License

MIT — see `LICENSE`. Copyright (c) 2026 Rene Turcios.
