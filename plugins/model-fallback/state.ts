import { FALLBACK_MODELS, MAX_SWITCH_VALUES, fields, type MaxSwitchValue } from "./fields.ts";

export const defaults = Object.freeze({
  enabled: true,
  fallbackChain: FALLBACK_MODELS,
  maxSwitchesPerTurn: "2" as MaxSwitchValue,
  switchOnMidStream: true,
  switchOnContentFilter: true,
});

export type Settings = {
  readonly enabled: boolean;
  readonly fallbackChain: string;
  readonly maxSwitchesPerTurn: MaxSwitchValue;
  readonly switchOnMidStream: boolean;
  readonly switchOnContentFilter: boolean;
};

export const HISTORY_LIMIT = 30;
export const MAX_ATTEMPT_AGE_MS = 24 * 60 * 60 * 1000;

export type TurnState = {
  requestId: string;
  attemptNumber: number;
  tried: string[];
  switchCount: number;
  switchedRequestId?: string | null;
  updatedAt: number;
};

export type HistoryEntry = {
  at: number;
  threadId: string;
  fromModel: string;
  toModel: string;
  reason: string;
  attemptNumber: number;
};

function clampString(name: keyof typeof defaults, value: unknown): string {
  const field = fields[name];
  const fallback = typeof defaults[name] === "string" ? (defaults[name] as string) : "";
  if (typeof value !== "string") return fallback;
  if (name === "fallbackChain") return value.trim().slice(0, 500);
  if (field.type === "select") {
    const options = field.options as readonly string[];
    return options.includes(value) ? value : fallback;
  }
  return value.trim();
}

export function resolveSettings(values?: Record<string, unknown> | null): Settings {
  const source = values ?? {};
  const enabled = typeof source.enabled === "boolean" ? source.enabled : defaults.enabled;
  const maxSwitches = clampString("maxSwitchesPerTurn", source.maxSwitchesPerTurn);
  return {
    enabled,
    fallbackChain: clampString("fallbackChain", source.fallbackChain),
    maxSwitchesPerTurn: (MAX_SWITCH_VALUES as readonly string[]).includes(maxSwitches)
      ? (maxSwitches as MaxSwitchValue)
      : defaults.maxSwitchesPerTurn,
    switchOnMidStream: typeof source.switchOnMidStream === "boolean"
      ? source.switchOnMidStream
      : defaults.switchOnMidStream,
    switchOnContentFilter: typeof source.switchOnContentFilter === "boolean"
      ? source.switchOnContentFilter
      : defaults.switchOnContentFilter,
  };
}

function parseTurn(value: unknown): TurnState | null {
  if (typeof value !== "object" || value === null) return null;
  const record = value as Record<string, unknown>;
  if (typeof record.requestId !== "string" || typeof record.attemptNumber !== "number" || !Number.isFinite(record.attemptNumber)) {
    return null;
  }
  const tried = Array.isArray(record.tried)
    ? record.tried.filter((item): item is string => typeof item === "string")
    : [];
  const switchCount = typeof record.switchCount === "number" && Number.isFinite(record.switchCount)
    ? Math.max(0, Math.floor(record.switchCount))
    : 0;
  const updatedAt = typeof record.updatedAt === "number" && Number.isFinite(record.updatedAt)
    ? record.updatedAt
    : Date.now();
  const switchedRequestId = typeof record.switchedRequestId === "string"
    ? record.switchedRequestId
    : null;
  return {
    requestId: record.requestId,
    attemptNumber: Math.max(1, Math.floor(record.attemptNumber)),
    tried: [...new Set(tried)].slice(-100),
    switchCount,
    switchedRequestId,
    updatedAt,
  };
}

function parseHistory(value: unknown): HistoryEntry[] {
  if (!Array.isArray(value)) return [];
  const entries: HistoryEntry[] = [];
  for (const item of value) {
    if (typeof item !== "object" || item === null) continue;
    const record = item as Record<string, unknown>;
    if (typeof record.at !== "number" || typeof record.threadId !== "string"
      || typeof record.fromModel !== "string" || typeof record.toModel !== "string"
      || typeof record.reason !== "string" || typeof record.attemptNumber !== "number") continue;
    entries.push({
      at: record.at,
      threadId: record.threadId,
      fromModel: record.fromModel,
      toModel: record.toModel,
      reason: record.reason,
      attemptNumber: Math.max(1, Math.floor(record.attemptNumber)),
    });
  }
  return entries.slice(-HISTORY_LIMIT);
}

export function createStateStore(bb: { storage: { kv: { get<T>(key: string): Promise<T | undefined>; set(key: string, value: unknown): Promise<void>; delete(key: string): Promise<void> } } }) {
  async function getTurn(threadId: string, now = Date.now()): Promise<TurnState | null> {
    const raw = await bb.storage.kv.get<unknown>(`turn:${threadId}`);
    const parsed = parseTurn(raw);
    if (!parsed) return null;
    if (now - parsed.updatedAt > MAX_ATTEMPT_AGE_MS) {
      await bb.storage.kv.delete(`turn:${threadId}`);
      return null;
    }
    return parsed;
  }

  async function setTurn(threadId: string, turn: TurnState): Promise<void> {
    await bb.storage.kv.set(`turn:${threadId}`, {
      ...turn,
      tried: [...new Set(turn.tried)].slice(-100),
    });
  }

  async function clearTurn(threadId: string): Promise<void> {
    await bb.storage.kv.delete(`turn:${threadId}`);
  }

  async function history(): Promise<HistoryEntry[]> {
    return parseHistory(await bb.storage.kv.get<unknown>("history"));
  }

  async function appendHistory(entry: HistoryEntry): Promise<void> {
    const existing = await history();
    const next = [...existing, { ...entry, reason: entry.reason.slice(0, 200) }].slice(-HISTORY_LIMIT);
    await bb.storage.kv.set("history", next);
  }

  async function clearHistory(): Promise<void> {
    await bb.storage.kv.set("history", []);
  }

  return { getTurn, setTurn, clearTurn, history, appendHistory, clearHistory };
}

export type StateStore = ReturnType<typeof createStateStore>;

export function beginAttempt(current: TurnState | null, requestId: string, attemptNumber: number, currentModel: string, now: number): TurnState {
  if (current && attemptNumber > 1 && attemptNumber < current.attemptNumber) {
    return current;
  }
  if (!current || (attemptNumber === 1 && current.requestId !== requestId)) {
    return {
      requestId,
      attemptNumber,
      tried: currentModel ? [...new Set([currentModel])] : [],
      switchCount: 0,
      switchedRequestId: null,
      updatedAt: now,
    };
  }
  return {
    ...current,
    requestId,
    attemptNumber: Math.max(current.attemptNumber, attemptNumber),
    tried: currentModel && !current.tried.includes(currentModel)
      ? [...current.tried, currentModel]
      : [...current.tried],
    switchCount: current.switchCount,
    switchedRequestId: current.switchedRequestId ?? null,
    updatedAt: now,
  };
}
