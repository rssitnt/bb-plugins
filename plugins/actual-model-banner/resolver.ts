import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

export const HARNESS_PROVIDER_ID = "bb-harness";

const PROVIDER_THREAD_RE = /^pi-conversation:(0|[1-9][0-9]*)$/;
const SKIPPED_STOP_REASONS = new Set(["aborted", "error"]);

export interface ActualModelRecord {
  provider: string;
  model: string;
  entryId: number;
  timestamp: number | null;
}

export interface ResolveActualModelInput {
  providerId: string | null;
  providerThreadId: string | null;
  selectedModel: string | null;
  dataDir?: string | null;
}

export interface ActualModelState {
  active: boolean;
  providerThreadId: string | null;
  selectedModel: string | null;
  actualProvider: string | null;
  actualModel: string | null;
  actualModelKey: string | null;
  entryId: number | null;
  timestamp: number | null;
}

function normalizedText(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

/** Strict parser for `pi-conversation:<integer>`. */
export function parseConversationId(providerThreadId: string | null | undefined): number | null {
  if (typeof providerThreadId !== "string") return null;
  const match = PROVIDER_THREAD_RE.exec(providerThreadId.trim());
  if (!match) return null;
  const id = Number(match[1]);
  if (!Number.isSafeInteger(id) || id < 0) return null;
  return id;
}

export const HARNESS_DB_RELATIVE_CANDIDATES: readonly string[] = Object.freeze([
  "plugins/ai-harness-provider/files/harness.sqlite",
  "plugins/bb--harness/files/harness.sqlite",
]);

/** Read-only `harness.sqlite` paths inside the BB data directory, in priority order. */
export function getHarnessDbPaths(dataDir: string | null | undefined): string[] {
  const dir = normalizedText(dataDir);
  if (!dir) return [];
  return HARNESS_DB_RELATIVE_CANDIDATES.map((relative) => join(dir, ...relative.split("/")));
}

/** Read-only `harness.sqlite` path inside the BB data directory (first candidate for compatibility). */
export function getHarnessDbPath(dataDir: string | null | undefined): string | null {
  return getHarnessDbPaths(dataDir)[0] ?? null;
}

export function inactiveState(partial: Partial<ActualModelState> = {}): ActualModelState {
  return {
    active: false,
    providerThreadId: null,
    selectedModel: null,
    actualProvider: null,
    actualModel: null,
    actualModelKey: null,
    entryId: null,
    timestamp: null,
    ...partial,
  };
}

function parseAssistantRecord(record: string, entryId: number): ActualModelRecord | null {
  // Cheap pre-filter before parsing potentially large transcript records.
  if (!record.includes('"assistant"') || !record.includes('"role"')) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(record);
  } catch {
    return null;
  }
  if (typeof parsed !== "object" || parsed === null) return null;
  const model = (parsed as { model?: unknown }).model;
  if (!Array.isArray(model)) return null;
  for (let index = model.length - 1; index >= 0; index -= 1) {
    const message = model[index];
    if (typeof message !== "object" || message === null) continue;
    const entry = message as Record<string, unknown>;
    if (entry.role !== "assistant") continue;
    if (typeof entry.stopReason === "string" && SKIPPED_STOP_REASONS.has(entry.stopReason)) continue;
    const provider = normalizedText(entry.provider);
    const modelId = normalizedText(entry.model);
    if (!provider || !modelId) continue;
    const rawTimestamp = entry.timestamp;
    const timestamp = typeof rawTimestamp === "number" && Number.isFinite(rawTimestamp) && Number.isInteger(rawTimestamp)
      ? rawTimestamp
      : typeof rawTimestamp === "number" && Number.isFinite(rawTimestamp)
        ? Math.trunc(rawTimestamp)
        : null;
    return { provider, model: modelId, entryId, timestamp };
  }
  return null;
}

/**
 * Reads the latest completed or tool-using assistant message for a conversation.
 * Opens the database strictly read-only and never creates or modifies files.
 */
export function readLatestAssistantModel(dbPath: string, conversationId: number): ActualModelRecord | null {
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    const statement = db.prepare(
      "select id, record from entries where conversation_id = ? order by commit_seq desc, id desc",
    );
    const rows = typeof statement.iterate === "function"
      ? statement.iterate(conversationId)
      : statement.all(conversationId);
    for (const row of rows as Iterable<{ id: unknown; record: unknown }>) {
      if (typeof row.record !== "string") continue;
      const entryId = typeof row.id === "number" && Number.isInteger(row.id) ? row.id : Number(row.id);
      if (!Number.isSafeInteger(entryId)) continue;
      const found = parseAssistantRecord(row.record, entryId);
      if (found) return found;
    }
    return null;
  } finally {
    db.close();
  }
}

/**
 * Resolves the actual bb-harness model for a thread. Any mismatch of provider,
 * thread identity, path, schema or filesystem state fails closed to inactive.
 */
export function resolveActualModel(input: ResolveActualModelInput): ActualModelState {
  const providerThreadId = normalizedText(input.providerThreadId);
  const selectedModel = normalizedText(input.selectedModel);
  const base = inactiveState({ providerThreadId, selectedModel });
  if (input.providerId !== HARNESS_PROVIDER_ID) return base;
  const conversationId = parseConversationId(providerThreadId);
  if (conversationId === null) return base;
  const dataDir = input.dataDir === undefined ? process.env.BB_DATA_DIR : input.dataDir;
  const candidatePaths = getHarnessDbPaths(dataDir);
  for (const dbPath of candidatePaths) {
    try {
      if (!existsSync(dbPath) || !statSync(dbPath).isFile()) continue;
      const actual = readLatestAssistantModel(dbPath, conversationId);
      if (!actual) continue;
      return {
        active: true,
        providerThreadId,
        selectedModel,
        actualProvider: actual.provider,
        actualModel: actual.model,
        actualModelKey: `${actual.provider}/${actual.model}`,
        entryId: actual.entryId,
        timestamp: actual.timestamp,
      };
    } catch {
      continue;
    }
  }
  return base;
}
