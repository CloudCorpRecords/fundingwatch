# Changelog

## 0.1.0 (2026-12-10)

- First release: a forwarding client for the hosted com.funding-radar/radar MCP server (v1.2.0). All captured tools are answered locally for tools/list, and every tools/call is forwarded upstream over a streamable-HTTP JSON-RPC session (initialize, notifications/initialized, tools/call, honouring the Mcp-Session-Id header when the upstream issues one).
- Tools: `funding_events`, `pair_briefing`, `funding_history`, `settlement_calendar`, `spread_pairs`, `radar_about`, `pair_search`, `alert_options` — the kept captured surface, 8 tools.
- Upstream results pass through verbatim, including the isError flag; upstream failures surface as `fundingwatch error:` text results.
- One bin serves the CLI (one subcommand per tool, plus `--version`) and the stdio MCP server (`mcp` subcommand). The registry record declares no headers on the remote, so no auth header is ever sent.
