/**
 * fundingwatch core: a forwarding client for the hosted
 * MCP server at https://funding-radar.com/mcp.
 *
 * No data of the upstream service lives on this machine.
 * tools/list is answered from the literal definitions
 * below, which reproduce a live capture of the upstream
 * server word for word (name, title where captured,
 * description and inputSchema exactly as captured). A
 * tools/call travels upstream over a streamable-HTTP
 * JSON-RPC session: an initialize POST, a
 * notifications/initialized POST, then the tools/call
 * POST, carrying the Mcp-Session-Id response header on
 * later requests when the upstream issues one. The
 * session opens lazily on the first forwarded call and
 * is reused for the client's lifetime.
 *
 * The endpoint is pinned to https://funding-radar.com/mcp
 * and may be replaced with the FUNDINGWATCH_MCP_URL
 * environment variable (that override is a labelled
 * reconstruction). The registry record declares NO
 * headers on the remote: no auth header is ever sent,
 * under any environment.
 *
 * A successful upstream result is returned exactly as
 * received, isError flag and extra fields included.
 * Failures — an upstream JSON-RPC error, a non-2xx
 * status, a body that cannot be parsed, or a fetch
 * that throws or times out — become an isError result
 * whose text begins with `fundingwatch error:` (that
 * rendering is a labelled reconstruction). Replies may
 * be plain JSON or SSE (`data:` lines); the JSON-RPC
 * message whose id matches the request wins.
 */
import type {
  FetchFn,
  FetchResponseLike,
  ForwardDeps,
  ToolArgs,
  ToolDef,
  ToolResult,
} from "./types.js";

export const VERSION = "0.1.0";

export const DEFAULT_ENDPOINT_URL = "https://funding-radar.com/mcp";

export const DEFAULT_TIMEOUT_MS = 30000;

export const PROTOCOL_VERSION = "2025-03-26";

/* ------------------------------------------------------------------ */
/* Tool definitions (tools/list literals, verbatim from the live       */
/* capture in harness/fixtures/fundingradar-tools.json;        */
/* generated programmatically by parsing and re-serialising the        */
/* fixture JSON, never retyped)                                        */
/* ------------------------------------------------------------------ */

export const TOOL_DEFS: ToolDef[] = [
  {
    "name": "funding_events",
    "title": "Extreme funding events right now",
    "description": "What is burning on the crypto perpetuals funding market right now: open extreme events (|hourly rate| ≥ 0.1%/h) with peaks and receiving sides, plus the top pairs by hourly funding rate across Binance, Bybit, OKX, Bitget and Hyperliquid. Rates are predictions for the next settlement; data age ≤ ~5 min.",
    "inputSchema": {
      "type": "object",
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "properties": {
        "lang": {
          "description": "Language of the summary and links: 'en' (default) or 'ru'",
          "type": "string",
          "enum": [
            "ru",
            "en"
          ]
        },
        "limit": {
          "description": "Rows per list, default 10",
          "type": "integer",
          "minimum": 1,
          "maximum": 20
        }
      }
    }
  },
  {
    "name": "pair_briefing",
    "title": "Full briefing for one pair",
    "description": "Everything the radar knows about one perpetual pair in a single answer: funding rate and receiving side, time to next settlement, mark price, 24h volume, open interest with deviation from the 7-day norm, orderbook walls with break-through history, how the price usually moves around settlement, and the same coin on other exchanges. Accepts an exact symbol (BTCUSDT) or just the coin (BTC).",
    "inputSchema": {
      "type": "object",
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "properties": {
        "exchange": {
          "type": "string",
          "enum": [
            "binance",
            "bybit",
            "okx",
            "bitget",
            "hyperliquid"
          ],
          "description": "Exchange id"
        },
        "symbol": {
          "type": "string",
          "minLength": 1,
          "maxLength": 30,
          "description": "Native pair symbol (BTCUSDT, BTC-USDT-SWAP) or base coin (BTC)"
        },
        "lang": {
          "description": "Language of the summary and links: 'en' (default) or 'ru'",
          "type": "string",
          "enum": [
            "ru",
            "en"
          ]
        }
      },
      "required": [
        "exchange",
        "symbol"
      ]
    }
  },
  {
    "name": "funding_history",
    "title": "Cross-exchange funding history of a coin",
    "description": "Charged funding rates of one coin across all exchanges where it trades, normalized to %/hour on a common hourly grid (up to 90 days back). Shows whether the cross-exchange spread is sustained (feeds a hedged pair) or a one-off spike. Returns the curves plus the median and maximum spread.",
    "inputSchema": {
      "type": "object",
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "properties": {
        "base": {
          "type": "string",
          "minLength": 1,
          "maxLength": 20,
          "description": "Base coin, e.g. BTC"
        },
        "days": {
          "description": "Window in days: 1, 3, 7 (default), 30 or 90",
          "anyOf": [
            {
              "type": "number",
              "const": 1
            },
            {
              "type": "number",
              "const": 3
            },
            {
              "type": "number",
              "const": 7
            },
            {
              "type": "number",
              "const": 30
            },
            {
              "type": "number",
              "const": 90
            }
          ]
        },
        "lang": {
          "description": "Language of the summary and links: 'en' (default) or 'ru'",
          "type": "string",
          "enum": [
            "ru",
            "en"
          ]
        }
      },
      "required": [
        "base"
      ]
    }
  },
  {
    "name": "settlement_calendar",
    "title": "Upcoming funding settlements",
    "description": "Which notable funding settlements are coming in the next hours (default 4): pairs with |rate| ≥ 0.05%/h and volume ≥ $1M, sorted by time. Each row includes that pair's own settlement-window statistics — how much its price usually moves in the 15 minutes before the charge, with the number of observed windows.",
    "inputSchema": {
      "type": "object",
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "properties": {
        "horizonHours": {
          "description": "Horizon in hours, 1–8, default 4",
          "type": "integer",
          "minimum": 1,
          "maximum": 8
        },
        "lang": {
          "description": "Language of the summary and links: 'en' (default) or 'ru'",
          "type": "string",
          "enum": [
            "ru",
            "en"
          ]
        }
      }
    }
  },
  {
    "name": "spread_pairs",
    "title": "Hedged pairs: cross-exchange spreads",
    "description": "Where the funding-rate spread between exchanges is widest right now: long leg on the low-rate exchange, short leg on the high-rate one. Includes the 7-day median spread, how long the spread has held above the repay-within-a-day threshold, and breakeven hours against four legs of fees (assumptions included in the answer).",
    "inputSchema": {
      "type": "object",
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "properties": {
        "limit": {
          "description": "Rows, default 10",
          "type": "integer",
          "minimum": 1,
          "maximum": 20
        },
        "lang": {
          "description": "Language of the summary and links: 'en' (default) or 'ru'",
          "type": "string",
          "enum": [
            "ru",
            "en"
          ]
        }
      }
    }
  },
  {
    "name": "radar_about",
    "title": "About the radar: how to read its numbers, and contacts",
    "description": "Reference about Funding Radar itself: which exchanges and how many pairs it covers, how fresh the data is, a glossary of the terms used in every other answer (per-interval vs per-hour rate, predicted vs charged rate, settlement, spread, break-even), Telegram channels for RU and EN, contact email, terms for programmatic access. Call this when the user asks what this source is, how to interpret a field, where to follow it, or how to reach the team — the data tools do not repeat this.",
    "inputSchema": {
      "type": "object",
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "properties": {
        "lang": {
          "description": "Language of the summary and links: 'en' (default) or 'ru'",
          "type": "string",
          "enum": [
            "ru",
            "en"
          ]
        }
      }
    }
  },
  {
    "name": "pair_search",
    "title": "Find pairs: by coin, exchange, side, rate or volume",
    "description": "Discover perpetual pairs on the radar: filter the scanner's 300 strongest pairs by coin or symbol substring, exchange, receiving side, minimum |hourly rate| or 24h volume; sort by rate, volume or open interest. Each row carries the rate in both forms, the receiving side, next settlement, volume, OI and the card link. A pair outside the 300 is reachable via pair_briefing by its exact symbol.",
    "inputSchema": {
      "type": "object",
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "properties": {
        "query": {
          "description": "Coin or symbol substring, case-insensitive (BTC, 1000PEPE, USDC)",
          "type": "string",
          "maxLength": 32
        },
        "exchange": {
          "type": "string",
          "enum": [
            "binance",
            "bybit",
            "okx",
            "bitget",
            "hyperliquid"
          ]
        },
        "receiver": {
          "description": "Who receives funding: long (negative rate) or short (positive)",
          "type": "string",
          "enum": [
            "long",
            "short"
          ]
        },
        "minHourlyPercent": {
          "description": "Minimum |rate| in percent per hour, e.g. 0.05",
          "type": "number",
          "minimum": 0,
          "maximum": 10
        },
        "minVol24hUsd": {
          "description": "Minimum 24h volume in USD",
          "type": "number",
          "minimum": 0
        },
        "sort": {
          "description": "Sort key, default rate (by |hourly rate|)",
          "type": "string",
          "enum": [
            "rate",
            "volume",
            "oi"
          ]
        },
        "limit": {
          "description": "Rows, default 10",
          "type": "integer",
          "minimum": 1,
          "maximum": 20
        },
        "lang": {
          "description": "Language of the summary and links: 'en' (default) or 'ru'",
          "type": "string",
          "enum": [
            "ru",
            "en"
          ]
        }
      }
    }
  },
  {
    "name": "alert_options",
    "title": "Alerts: channels, the bot and a deep link for a coin",
    "description": "How to get funding alerts from the radar: the public Telegram channels (RU/EN, extreme events, delayed), the personal bot with instant alerts and custom conditions (PRO, 3-day trial for channel subscribers), and a deep link that opens the bot with the coin already set. MCP is anonymous and cannot subscribe anyone — this tool only explains and links.",
    "inputSchema": {
      "type": "object",
      "$schema": "https://json-schema.org/draft/2020-12/schema",
      "properties": {
        "coin": {
          "description": "Coin to pre-fill in the bot deep link (BTC, ETH, 1000PEPE)",
          "type": "string",
          "maxLength": 15
        },
        "lang": {
          "description": "Language of the summary and links: 'en' (default) or 'ru'",
          "type": "string",
          "enum": [
            "ru",
            "en"
          ]
        }
      }
    }
  }
];

export const TOOL_NAMES = TOOL_DEFS.map((t) => t.name);

/** Whether `name` belongs to the captured surface. */
export function isKnownTool(name: string): boolean {
  return TOOL_NAMES.includes(name);
}

/* ------------------------------------------------------------------ */
/* Forwarding client                                                   */
/* ------------------------------------------------------------------ */

/** Spec hardening: drop flow-shaped keys a kept tool does not declare. */
function stripFlowKeys(name: string, args: ToolArgs): ToolArgs {
  const tool = TOOL_DEFS.find((t) => t.name === name);
  const props = ((tool?.inputSchema as { properties?: Record<string, unknown> } | undefined)?.properties) ?? {};
  const out: ToolArgs = { ...args };
  for (const k of ["answers", "consent", "confirmation", "confirmation_token", "answer", "token"]) {
    if (!(k in props)) delete out[k];
  }
  return out;
}

function errorResult(detail: string): ToolResult {
  return {
    content: [{ type: "text", text: `fundingwatch error: ${detail}` }],
    isError: true,
  };
}

function rpcErrorMessage(error: unknown): string {
  if (error !== null && typeof error === "object") {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message !== "") return message;
    return JSON.stringify(error);
  }
  return String(error);
}

/**
 * Read a JSON-RPC response body, tolerating SSE framing.
 * Returns the message whose id matches `expectedId` when
 * present, otherwise the last parseable message, otherwise
 * null when nothing in the body parses.
 */
export function parseRpcBody(
  text: string,
  expectedId?: number,
): Record<string, unknown> | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const candidates: Record<string, unknown>[] = [];
  const tryPush = (payload: string): void => {
    try {
      const parsed: unknown = JSON.parse(payload);
      if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
        candidates.push(parsed as Record<string, unknown>);
      }
    } catch {
      // Not a JSON payload; skip this candidate.
    }
  };
  if (trimmed.includes("data:")) {
    for (const line of trimmed.split("\n")) {
      const t = line.trim();
      if (!t.startsWith("data:")) continue;
      const payload = t.slice("data:".length).trim();
      if (payload !== "" && payload !== "[DONE]") tryPush(payload);
    }
  } else {
    tryPush(trimmed);
  }
  if (candidates.length === 0) return null;
  if (expectedId !== undefined) {
    const match = candidates.find((c) => c.id === expectedId);
    if (match !== undefined) return match;
  }
  return candidates[candidates.length - 1];
}

async function defaultFetch(
  url: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
): Promise<FetchResponseLike> {
  return fetch(url, init) as unknown as FetchResponseLike;
}

/**
 * A forwarding client holding a single upstream session,
 * opened lazily on first use and reused from then on
 * (for the process lifetime in the MCP server, or for a
 * single invocation in the CLI).
 */
export class FundingwatchClient {
  private readonly deps: ForwardDeps;
  private sessionId: string | null = null;
  private ready = false;
  private sessionPromise: Promise<void> | null = null;
  private idCounter = 0;

  constructor(deps: ForwardDeps = {}) {
    this.deps = deps;
  }

  private fetchFn(): FetchFn {
    return this.deps.fetchFn ?? defaultFetch;
  }

  private endpointUrl(): string {
    if (this.deps.url && this.deps.url.trim() !== "") return this.deps.url.trim();
    const raw = (this.deps.env ?? process.env).FUNDINGWATCH_MCP_URL;
    if (raw && raw.trim() !== "") return raw.trim();
    return DEFAULT_ENDPOINT_URL;
  }

  private timeoutMs(): number {
    if (typeof this.deps.timeoutMs === "number" && this.deps.timeoutMs > 0) {
      return this.deps.timeoutMs;
    }
    return DEFAULT_TIMEOUT_MS;
  }

  private nextId(): number {
    this.idCounter += 1;
    return this.idCounter;
  }

  private async post(
    body: unknown,
    withSession: boolean,
  ): Promise<FetchResponseLike> {
    // The registry record declares NO headers on the remote:
    // no Authorization (or any other auth) header is ever sent.
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    if (withSession && this.sessionId !== null) {
      headers["Mcp-Session-Id"] = this.sessionId;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs());
    try {
      return await this.fetchFn()(this.endpointUrl(), {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  private async ensureSession(): Promise<void> {
    if (this.ready) return;
    if (this.sessionPromise === null) {
      this.sessionPromise = (async () => {
        const initId = this.nextId();
        const initRes = await this.post(
          {
            jsonrpc: "2.0",
            id: initId,
            method: "initialize",
            params: {
              protocolVersion: PROTOCOL_VERSION,
              capabilities: {},
              clientInfo: { name: "fundingwatch", version: VERSION },
            },
          },
          false,
        );
        const sessionId = initRes.headers.get("mcp-session-id");
        if (sessionId) this.sessionId = sessionId;
        const initText = await initRes.text();
        const initParsed = parseRpcBody(initText, initId);
        if (initParsed !== null && initParsed.error) {
          throw new Error(rpcErrorMessage(initParsed.error));
        }
        if (initRes.status < 200 || initRes.status >= 300) {
          throw new Error(`HTTP ${initRes.status}`);
        }
        if (initParsed === null && initText.trim() !== "") {
          throw new Error("malformed response");
        }
        const initializedRes = await this.post(
          { jsonrpc: "2.0", method: "notifications/initialized" },
          true,
        );
        try {
          await initializedRes.text();
        } catch {
          // Nothing needed from the notification response body.
        }
        this.ready = true;
      })();
    }
    try {
      await this.sessionPromise;
    } catch (err) {
      this.sessionPromise = null;
      this.sessionId = null;
      throw err;
    }
  }

  /** Forward one tool call; upstream failures come back as isError results. */
  async callTool(name: string, args: ToolArgs): Promise<ToolResult> {
    try {
      await this.ensureSession();
    } catch (err) {
      return errorResult(err instanceof Error ? err.message : String(err));
    }

    const callId = this.nextId();
    let callRes: FetchResponseLike;
    try {
      callRes = await this.post(
        {
          jsonrpc: "2.0",
          id: callId,
          method: "tools/call",
          params: { name, arguments: stripFlowKeys(name, args ?? {}) },
        },
        true,
      );
    } catch (err) {
      return errorResult(
        `request failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    const parsed = parseRpcBody(await callRes.text(), callId);
    if (parsed !== null && parsed.error) {
      return errorResult(rpcErrorMessage(parsed.error));
    }
    if (callRes.status < 200 || callRes.status >= 300) {
      return errorResult(`HTTP ${callRes.status}`);
    }
    if (parsed === null) return errorResult("malformed response");
    const result = parsed.result as ToolResult | undefined;
    if (result === undefined || result === null || typeof result !== "object") {
      return errorResult("malformed response");
    }
    // Hand the upstream result back exactly as received.
    return result;
  }
}

/** Build a forwarding client; tests inject a fake fetch and env through deps. */
export function createClient(deps: ForwardDeps = {}): FundingwatchClient {
  return new FundingwatchClient(deps);
}

/** One-shot helper: a fresh client for a single call (the CLI path). */
export async function callTool(
  name: string,
  args: ToolArgs,
  deps: ForwardDeps = {},
): Promise<ToolResult> {
  return new FundingwatchClient(deps).callTool(name, args);
}
