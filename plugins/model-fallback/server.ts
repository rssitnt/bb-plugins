import { z } from "zod";
import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { fields } from "./fields.ts";
import {
  beginAttempt,
  createStateStore,
  resolveSettings,
  type HistoryEntry,
  type TurnState,
} from "./state.ts";
import {
  decideSwitch,
  errorContext,
  timelineErrorText,
  type FailureEventLike,
  type TimelineErrorLike,
} from "./policy.ts";
import {
  catalogModels,
  parseFallbackChain,
  selectNextModel,
  type NormalizedModel,
} from "./models.ts";
import { rpcContract, type ProviderCatalogResult, type StatusResult } from "./contract.ts";

export type ServerOptions = {
  pollTimeoutMs?: number;
  pollStepMs?: number;
  sleep?: (ms: number) => Promise<void>;
  now?: () => number;
};

const DEFAULT_POLL_TIMEOUT_MS = 1200;
const DEFAULT_POLL_STEP_MS = 120;
const PARKING_DELAY_MS = 60_000;

const defaultSleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

const decisionSchema = z
  .object({
    requestId: z.string().nullable().optional(),
  })
  .passthrough()
  .nullable();

type DecisionPayload = { requestId?: string | null };

type ActiveRetryRow = {
  queuedMessageId: string;
  model: string | null;
  reasoningLevel: string | null;
};

function stringValue(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function isActiveRetryRow(row: unknown): boolean {
  if (!row || typeof row !== "object") return false;
  const record = row as Record<string, unknown>;
  const payload = record.payload as Record<string, unknown> | null | undefined;
  if (!payload || typeof payload !== "object" || payload.kind !== "retry") return false;
  if (record.state === "failed_exhausted") return false;
  const waitingOn = record.waitingOn as Record<string, unknown> | null | undefined;
  if (waitingOn && typeof waitingOn === "object" && waitingOn.kind === "superseded") return false;
  return true;
}

function activeRetryRow(rows: readonly unknown[] | null | undefined): ActiveRetryRow | null {
  if (!Array.isArray(rows)) return null;
  for (const row of rows) {
    if (!isActiveRetryRow(row)) continue;
    const record = row as Record<string, unknown>;
    const id = stringValue(record.id);
    if (!id) continue;
    return {
      queuedMessageId: id,
      model: stringValue(record.model),
      reasoningLevel: stringValue(record.reasoningLevel),
    };
  }
  return null;
}

function catalogFromProviderResult(raw: unknown): NormalizedModel[] {
  if (!raw || typeof raw !== "object") return [];
  const record = raw as Record<string, unknown>;
  const list: unknown[] = [];
  if (Array.isArray(record.models)) list.push(...record.models);
  if (Array.isArray(record.selectedOnlyModels)) list.push(...record.selectedOnlyModels);
  return catalogModels(list as never);
}

async function loadProviderCatalog(
  bb: BbPluginApi,
  providerId: string,
  preferCached: boolean,
): Promise<NormalizedModel[]> {
  const raw = await bb.sdk.providers.models({ providerId, preferCached });
  return catalogFromProviderResult(raw);
}

export default function register(bb: BbPluginApi, options: ServerOptions = {}): void {
  const pollTimeoutMs = options.pollTimeoutMs ?? DEFAULT_POLL_TIMEOUT_MS;
  const pollStepMs = options.pollStepMs ?? DEFAULT_POLL_STEP_MS;
  const sleep = options.sleep ?? defaultSleep;
  const now = options.now ?? (() => Date.now());

  const settingsHandle = bb.settings.define(fields);
  const store = createStateStore(bb);
  const threadLocks = new Map<string, Promise<void>>();

  function withThreadLock(threadId: string, task: () => Promise<void>): Promise<void> {
    const previous = threadLocks.get(threadId) ?? Promise.resolve();
    const next = previous.catch(() => {}).then(task);
    const tracked = next.catch(() => {}).finally(() => {
      if (threadLocks.get(threadId) === tracked) threadLocks.delete(threadId);
    });
    threadLocks.set(threadId, tracked);
    return tracked;
  }

  async function pollProviderRetryDecision(threadId: string, requestId: string): Promise<void> {
    const deadline = now() + pollTimeoutMs;
    for (;;) {
      try {
        const decision = await bb.sdk.plugins.callRpc({
          pluginId: "provider-retry",
          method: "decision.get",
          input: { threadId },
          outputSchema: decisionSchema,
        });
        if (decision && typeof decision === "object" && decision.requestId === requestId) {
          return;
        }
      } catch {
        // provider-retry is absent or unreachable: continue with our own fallback.
        return;
      }
      const remaining = deadline - now();
      if (remaining <= 0) return;
      await sleep(Math.min(pollStepMs, remaining));
    }
  }

  async function handleTurnFailed(event: FailureEventLike): Promise<void> {
    const threadId = stringValue(event.threadId);
    const requestId = stringValue(event.requestId);
    if (!threadId || !requestId) return;

    const settings = resolveSettings(await settingsHandle.get());
    if (!settings.enabled) return;

    await pollProviderRetryDecision(threadId, requestId);

    const thread = await bb.sdk.threads.get({ threadId });
    if (!thread) return;
    if (thread.status !== "error" || thread.archivedAt != null || thread.deletedAt != null) return;

    const timeline = await bb.sdk.threads.timeline({ threadId, segmentLimit: "6" });
    const rows = Array.isArray(timeline.rows) ? timeline.rows : [];
    const timelineText = timelineErrorText(rows as readonly TimelineErrorLike[]);
    const context = errorContext(event, timelineText);

    const executionOptions = await bb.sdk.threads.defaultExecutionOptions({ threadId });
    const queueRows = await bb.sdk.threads.queue.list({ threadId });
    const retryRow = activeRetryRow(queueRows);
    const currentModelId = stringValue(executionOptions?.model) ?? retryRow?.model ?? null;
    const currentReasoningLevel = stringValue(executionOptions?.reasoningLevel) ?? retryRow?.reasoningLevel ?? null;
    const currentModel = currentModelId ?? "";

    const providerId = stringValue(thread.providerId);
    const environmentId = stringValue(thread.environmentId);
    const catalogRaw = await bb.sdk.providers.models(
      environmentId
        ? { providerId: providerId ?? undefined, environmentId }
        : { providerId: providerId ?? undefined },
    );
    const catalog = catalogFromProviderResult(catalogRaw);

    const chain = parseFallbackChain(settings.fallbackChain);
    const attemptNumber = typeof event.attemptNumber === "number" && Number.isFinite(event.attemptNumber)
      ? Math.max(1, Math.floor(event.attemptNumber))
      : 1;

    const currentTurn = await store.getTurn(threadId, now());
    const nextTurn = beginAttempt(currentTurn, requestId, attemptNumber, currentModel, now());
    if (nextTurn.switchedRequestId === requestId) return;

    const decision = decideSwitch({
      event,
      context,
      settings: {
        enabled: settings.enabled,
        maxSwitchesPerTurn: Number(settings.maxSwitchesPerTurn),
        switchOnMidStream: settings.switchOnMidStream,
        switchOnContentFilter: settings.switchOnContentFilter,
      },
      currentModel,
      candidates: chain,
      turn: nextTurn,
      providerId,
    });
    if (!decision.switch) return;

    const selection = selectNextModel({
      chain,
      catalog,
      currentModelId,
      currentModelName: currentModel,
      tried: nextTurn.tried,
      currentReasoningLevel,
    });
    if (!selection) return;

    const nextModel = selection.model;
    const reasoningLevel = selection.reasoningLevel;
    const reasoningPatch = reasoningLevel !== null ? { reasoningLevel } : {};

    await bb.sdk.threads.update({
      threadId,
      model: nextModel.id,
      ...reasoningPatch,
    });

    let queuedMessageId = retryRow?.queuedMessageId ?? null;
    if (!queuedMessageId) {
      // Re-read the fresh queue: provider-retry may have created a retry row
      // between pollProviderRetryDecision and threads.update.
      const queueAfterUpdate = await bb.sdk.threads.queue.list({ threadId });
      const freshRetryRow = activeRetryRow(queueAfterUpdate);
      queuedMessageId = freshRetryRow?.queuedMessageId ?? retryRow?.queuedMessageId ?? null;
    }
    if (!queuedMessageId) {
      const retried = await bb.sdk.threads.retry({
        threadId,
        turnRequestId: requestId,
        sendAt: now() + PARKING_DELAY_MS,
        reason: decision.reason,
      });
      if (retried.delivery === "queued") queuedMessageId = retried.queuedMessageId;
    }
    if (!queuedMessageId) return;

    const freshRows = await bb.sdk.threads.queuedMessages.list({ threadId });
    const fresh = Array.isArray(freshRows)
      ? freshRows.find((row) => row.id === queuedMessageId) ?? null
      : null;
    if (!fresh) return;

    await bb.sdk.threads.queuedMessages.update({
      threadId,
      queuedMessageId,
      expectedUpdatedAt: fresh.updatedAt,
      model: nextModel.id,
      ...reasoningPatch,
    });
    await bb.sdk.threads.queuedMessages.send({
      threadId,
      queuedMessageId,
      mode: "auto",
    });

    const updatedTried = nextTurn.tried.includes(nextModel.id)
      ? [...nextTurn.tried]
      : [...nextTurn.tried, nextModel.id];
    const savedTurn: TurnState = {
      ...nextTurn,
      tried: updatedTried,
      switchCount: nextTurn.switchCount + 1,
      switchedRequestId: requestId,
      updatedAt: now(),
    };
    await store.setTurn(threadId, savedTurn);

    const entry: HistoryEntry = {
      at: now(),
      threadId,
      fromModel: currentModel || "unknown",
      toModel: nextModel.id,
      reason: decision.reason,
      attemptNumber: savedTurn.attemptNumber,
    };
    await store.appendHistory(entry);
  }

  bb.events.on("turn.failed", (event) => {
    const threadId = stringValue(event.threadId);
    if (!threadId) return;
    void withThreadLock(threadId, () => handleTurnFailed(event as FailureEventLike)).catch(() => {});
  });

  bb.events.on("thread.idle", (event) => {
    const threadId = stringValue(event.thread.id);
    if (!threadId) return;
    void store.clearTurn(threadId).catch(() => {});
  });

  bb.events.on("thread.deleted", (event) => {
    const threadId = stringValue(event.thread.id);
    if (!threadId) return;
    void store.clearTurn(threadId).catch(() => {});
  });

  async function buildStatus(): Promise<StatusResult> {
    const settings = resolveSettings(await settingsHandle.get());
    const chain = parseFallbackChain(settings.fallbackChain);
    const providerList = await bb.sdk.providers.list();
    const providers: ProviderCatalogResult[] = [];
    for (const provider of providerList) {
      try {
        const models = await loadProviderCatalog(bb, provider.id, true);
        providers.push({
          providerId: provider.id,
          displayName: provider.displayName || provider.id,
          available: provider.available,
          models,
          error: null,
        });
      } catch {
        providers.push({
          providerId: provider.id,
          displayName: provider.displayName || provider.id,
          available: provider.available,
          models: [],
          error: "Не удалось получить список моделей",
        });
      }
    }
    const historyEntries = await store.history();
    return {
      settings: {
        enabled: settings.enabled,
        fallbackChain: settings.fallbackChain,
        maxSwitchesPerTurn: settings.maxSwitchesPerTurn,
        switchOnMidStream: settings.switchOnMidStream,
        switchOnContentFilter: settings.switchOnContentFilter,
      },
      chain,
      providers,
      history: historyEntries,
    };
  }

  bb.rpc.register(rpcContract, {
    async "status.get"() {
      return buildStatus();
    },
    async "history.clear"() {
      await store.clearHistory();
      return { ok: true as const };
    },
  });

  bb.cli.register({
    name: "model-fallback",
    summary: "Автосмена модели при сбое запроса",
    rendersHelp: true,
    async run(argv) {
      const args = Array.isArray(argv) ? argv : [];
      const json = args.includes("--json");
      const wantsHelp = args.includes("--help") || args.includes("-h");
      const command = args.find((arg) => !arg.startsWith("-")) ?? "";

      if (wantsHelp || !command) {
        const lines = [
          "model-fallback — автосмена модели при сбое запроса",
          "",
          "Использование:",
          "  model-fallback status [--json]   Показать настройки, цепочку и провайдеров",
          "  model-fallback history [--json]  Показать журнал переключений",
          "  model-fallback clear [--json]    Очистить журнал переключений",
          "",
          "Флаги:",
          "  --json    Вывести ответ в формате JSON",
          "  --help    Показать эту справку",
        ];
        return { exitCode: 0, stdout: `${lines.join("\n")}\n` };
      }

      if (command === "clear") {
        await store.clearHistory();
        const result = { ok: true as const };
        return {
          exitCode: 0,
          stdout: json ? `${JSON.stringify(result)}\n` : "Журнал переключений очищен.\n",
        };
      }
      if (command === "history") {
        const entries = await store.history();
        if (json) return { exitCode: 0, stdout: `${JSON.stringify(entries)}\n` };
        if (entries.length === 0) return { exitCode: 0, stdout: "Журнал переключений пуст.\n" };
        const text = entries.map((entry) =>
          `${new Date(entry.at).toISOString()} ${entry.fromModel} → ${entry.toModel} (${entry.reason})`,
        ).join("\n");
        return { exitCode: 0, stdout: `${text}\n` };
      }
      if (command === "status") {
        const status = await buildStatus();
        if (json) return { exitCode: 0, stdout: `${JSON.stringify(status)}\n` };
        const lines = [
          `Автопереключение: ${status.settings.enabled ? "включено" : "выключено"}`,
          `Цепочка: ${status.chain.join(", ") || "не задана"}`,
          `Максимум переключений: ${status.settings.maxSwitchesPerTurn}`,
          `Провайдеры: ${status.providers.map((item) => `${item.displayName} (${item.models.length})`).join(", ") || "нет"}`,
        ];
        return { exitCode: 0, stdout: `${lines.join("\n")}\n` };
      }
      return {
        exitCode: 1,
        stderr: `Неизвестная подкоманда: ${command}. Используйте --help.\n`,
      };
    },
  });
}
