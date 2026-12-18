export type ProviderErrorInfoLike = {
  category?: unknown;
  httpStatusCode?: unknown;
  providerCode?: unknown;
};

export type FailureEventLike = {
  threadId?: unknown;
  requestId?: unknown;
  turnId?: unknown;
  errorInfo?: ProviderErrorInfoLike | null;
  inputAccepted?: unknown;
  attemptNumber?: unknown;
  originPluginId?: unknown;
};

export type ErrorContext = {
  category: string;
  httpStatusCode: number | null;
  providerCode: string | null;
  text: string;
};

export type Decision =
  | { switch: true; reason: string }
  | { switch: false; reason: string };

export type TimelineErrorLike = {
  title?: unknown;
  detail?: unknown;
  kind?: unknown;
  systemKind?: unknown;
  message?: unknown;
  errorInfo?: ProviderErrorInfoLike | null;
  type?: unknown;
};

export type SwitchSettings = {
  enabled: boolean;
  maxSwitchesPerTurn: number;
  switchOnMidStream: boolean;
  switchOnContentFilter: boolean;
};

export type TurnProgress = {
  requestId: string;
  attemptNumber: number;
  tried: readonly string[];
  switchCount: number;
};

const NON_SWITCH_CATEGORIES = new Set([
  "context-window-exceeded",
  "max-output-tokens",
  "max-turns",
  "active-turn-not-steerable",
  "sandbox",
  "thread-rollback-failed",
]);

const NON_SWITCH_PATTERNS: readonly RegExp[] = [
  /context[-_\s]*window[-_\s]*exceeded/i,
  /context[-_\s]*length[-_\s]*exceeded/i,
  /context\s+overflow/i,
  /maximum\s+context\s+length/i,
  /prompt\s+is\s+too\s+long/i,
  /request\s+payload\s+size\s+exceeds/i,
  /input\s+token\s+count\s+exceeds/i,
  /max(?:imum)?[-_\s]*output[-_\s]*tokens?/i,
  /max[-_\s]*turns?/i,
  /active[-_\s]*turn[-_\s]*not[-_\s]*steerable/i,
  /thread[-_\s]*rollback[-_\s]*failed/i,
  /\baborted\b/i,
  /\bcancelled\b/i,
  /\buser\s+abort/i,
  /\bturn\s+cancelled/i,
];

const SWITCH_CATEGORIES = new Set([
  "rate-limit",
  "overloaded",
  "connection-failed",
  "stream-disconnected",
  "internal",
  "unauthorized",
  "billing",
  "budget-exceeded",
  "policy",
  "bad-request",
  "too-many-failed-attempts",
]);

const SWITCH_HTTP_STATUS = new Set([400, 401, 402, 403, 404, 429, 500, 502, 503, 504, 529]);

const SWITCH_TEXT_PATTERN = /rate[\s_-]*limit|too\s+many\s+requests|\b429\b|overloaded|\b503\b|\b529\b|connection[\s_-]*failed|stream[\s_-]*disconnected|internal\s+server\s+error|\b500\b|\b502\b|\b504\b|bad\s+gateway|unauthorized|billing|budget[\s_-]*exceeded|\b401\b|\b403\b|content[\s_-]*filter|prohibited_content|recitation|blocked\s+by\s+safety|bad[\s_-]*request|\b400\b|too[\s_-]*many[\s_-]*failed[\s_-]*attempts|model[\s_-]*not[\s_-]*found|\b404\b|available-regions|unsupported_country_region_territory|not\s+available\s+in\s+your\s+current\s+location|provider\s+request\s+failed|request\s+failed|fetch\s+failed|configured\s+subscription\s+gateway|empty_upstream_answer/i;

const KNOWN_HARNESS_FAMILIES: readonly { family: string; pattern: RegExp }[] = [
  { family: "deepseek", pattern: /deepseek/i },
  { family: "hydrogen", pattern: /hydrogen|gemini/i },
  { family: "astra", pattern: /astra|codex|gpt/i },
];

export function normalizeErrorInfo(info?: ProviderErrorInfoLike | null): {
  category: string;
  httpStatusCode: number | null;
  providerCode: string | null;
} {
  const category = typeof info?.category === "string" && info.category.trim() ? info.category.trim() : "unknown";
  const status = typeof info?.httpStatusCode === "number" && Number.isInteger(info.httpStatusCode)
    ? info.httpStatusCode
    : null;
  const providerCode = typeof info?.providerCode === "string" && info.providerCode.trim()
    ? info.providerCode.trim()
    : null;
  return { category, httpStatusCode: status, providerCode };
}

export function timelineErrorText(rows: readonly TimelineErrorLike[] | null | undefined): string {
  if (!Array.isArray(rows)) return "";
  let fallback = "";
  for (let index = rows.length - 1; index >= 0; index -= 1) {
    const row = rows[index];
    if (!row || typeof row !== "object") continue;
    const kind = typeof row.kind === "string" ? row.kind : "";
    const systemKind = typeof row.systemKind === "string" ? row.systemKind : "";
    if (kind && kind !== "system") continue;
    if (systemKind && systemKind !== "error") continue;
    const parts: string[] = [];
    for (const value of [row.title, row.detail, row.message]) {
      if (typeof value === "string" && value.trim()) parts.push(value.trim());
    }
    if (parts.length === 0) continue;
    const text = parts.join("\n");
    if (kind === "system" && systemKind === "error") return text;
    if (!systemKind && !fallback) fallback = text;
  }
  return fallback;
}

export function errorContext(event: FailureEventLike, timelineText: string): ErrorContext {
  const info = normalizeErrorInfo(event.errorInfo);
  return {
    category: info.category,
    httpStatusCode: info.httpStatusCode,
    providerCode: info.providerCode,
    text: timelineText,
  };
}

/** True when every configured fallback candidate is a bb-harness family its internal chain already exhausted. */
export function allKnownHarnessFamilies(candidates: readonly string[]): boolean {
  const trimmed = candidates.map((item) => item.trim()).filter(Boolean);
  if (trimmed.length === 0) return false;
  return trimmed.every((candidate) => KNOWN_HARNESS_FAMILIES.some(({ pattern }) => pattern.test(candidate)));
}

function hasBufferCandidateProtection(candidates: readonly string[]): boolean {
  return allKnownHarnessFamilies(candidates);
}

function isUserAbort(contextText: string): boolean {
  return /^\s*(?:aborted|cancelled)\s*$/im.test(contextText)
    || /\buser\s+(?:abort|cancel(?:led|ed)?)\b/i.test(contextText);
}

function isFallbackExhausted(text: string): boolean {
  return /all\s+model\s+fallbacks\s+exhausted/i.test(text);
}

function decidesByTextAndContext(context: ErrorContext, settings: SwitchSettings): Decision {
  const text = [context.text, context.providerCode ?? ""].filter(Boolean).join("\n");
  const category = context.category.toLowerCase();

  if (NON_SWITCH_CATEGORIES.has(category)) return { switch: false, reason: `non-switchable:${category}` };
  if (NON_SWITCH_PATTERNS.some((pattern) => pattern.test(text))) return { switch: false, reason: "non-switchable-text" };
  if (isUserAbort(text)) return { switch: false, reason: "user-abort" };
  if (context.httpStatusCode === 413) return { switch: false, reason: "context-overflow" };

  const contentFilterMentioned = /content[\s_-]*filter|prohibited_content|recitation|blocked\s+by\s+safety/i.test(text);
  if (!settings.switchOnContentFilter && (category === "policy" || (category === "unknown" && contentFilterMentioned))) {
    return { switch: false, reason: "content-filter-disabled" };
  }

  if (SWITCH_CATEGORIES.has(category)) {
    if (category === "bad-request") {
      if (context.httpStatusCode === 413 || /context|too\s+long/i.test(text)) {
        return { switch: false, reason: "context-overflow" };
      }
      if (context.httpStatusCode !== null && !SWITCH_HTTP_STATUS.has(context.httpStatusCode)) {
        return { switch: false, reason: "non-switchable-http" };
      }
    }
    return { switch: true, reason: category };
  }

  if (context.httpStatusCode !== null) {
    if (SWITCH_HTTP_STATUS.has(context.httpStatusCode)) {
      if (context.httpStatusCode === 400) return { switch: true, reason: "bad-request" };
      if (context.httpStatusCode === 401 || context.httpStatusCode === 403) return { switch: true, reason: "unauthorized" };
      if (context.httpStatusCode === 402) return { switch: true, reason: "billing" };
      if (context.httpStatusCode === 404) return { switch: true, reason: "not-found" };
      if (context.httpStatusCode === 429) return { switch: true, reason: "rate-limit" };
      if (context.httpStatusCode === 503 || context.httpStatusCode === 529) return { switch: true, reason: "overloaded" };
      return { switch: true, reason: "provider-failure" };
    }
  }

  if (SWITCH_TEXT_PATTERN.test(text)) return { switch: true, reason: "provider-failure" };

  if (category === "unknown" && /[A-Za-z]/.test(text) && !NON_SWITCH_PATTERNS.some((pattern) => pattern.test(text))) {
    return { switch: true, reason: "provider-failure" };
  }

  return { switch: false, reason: "not-switchable" };
}

export function decideSwitch(params: {
  event: FailureEventLike;
  context: ErrorContext;
  settings: SwitchSettings;
  currentModel: string;
  candidates: readonly string[];
  turn: TurnProgress;
  providerId?: string | null;
}): Decision {
  const { event, context, settings, candidates, turn, providerId } = params;
  if (!settings.enabled) return { switch: false, reason: "disabled" };
  const requestId = typeof event.requestId === "string" ? event.requestId : "";
  if (turn.requestId !== requestId) return { switch: false, reason: "stale-request" };
  if (turn.switchCount >= settings.maxSwitchesPerTurn) return { switch: false, reason: "switch-limit" };

  if (event.inputAccepted === true && !settings.switchOnMidStream) {
    return { switch: false, reason: "mid-stream-disabled" };
  }

  if ((providerId === "bb-harness" || hasBufferCandidateProtection(candidates)) && isFallbackExhausted(context.text)) {
    return { switch: false, reason: "fallback-loop-guard" };
  }

  const decision = decidesByTextAndContext(context, settings);
  if (!decision.switch) return decision;
  if (candidates.length === 0) return { switch: false, reason: "no-candidates" };
  return decision;
}
