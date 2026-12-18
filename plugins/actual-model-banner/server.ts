import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { rpcContract } from "./contract.ts";
import { HARNESS_PROVIDER_ID, inactiveState, resolveActualModel } from "./resolver.ts";

export const fields = {
  enabled: {
    type: "boolean" as const,
    label: "Показывать баннер реальной модели",
    description: "Предупреждает над полем ввода, когда bb-harness фактически отвечает моделью из автопереброса. Выключите, чтобы скрыть баннер.",
    default: true,
  },
};

function normalizeModel(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, 300) : null;
}

async function identityForThread(bb: BbPluginApi, threadId: string): Promise<string | null> {
  try {
    const rows = await bb.sdk.threads.events.list({
      threadId,
      types: ["thread/identity"],
      order: "desc",
      limit: "20",
    });
    for (const row of rows) {
      if (row.type !== "thread/identity") continue;
      const providerThreadId = (row as { data?: { providerThreadId?: unknown } }).data?.providerThreadId;
      if (typeof providerThreadId === "string" && providerThreadId.trim() !== "") return providerThreadId.trim();
    }
  } catch {
    // Unreadable identity is a safe inactive answer.
  }
  return null;
}

async function selectedForThread(bb: BbPluginApi, threadId: string, hint: string | null): Promise<string | null> {
  // The live composer picker already holds the user's selection; otherwise ask
  // BB which model the thread's next turn would use (override, last turn, default).
  if (hint) return hint;
  try {
    const options = await bb.sdk.threads.defaultExecutionOptions({ threadId });
    return normalizeModel(options?.model);
  } catch {
    return null;
  }
}

export default function register(bb: BbPluginApi): void {
  bb.settings.define(fields);
  bb.rpc.register(rpcContract, {
    async "actualModel.get"(input) {
      const threadId = typeof input?.threadId === "string" ? input.threadId.trim() : "";
      if (!threadId) return inactiveState();
      let providerId: string | null = null;
      try {
        const thread = await bb.sdk.threads.get({ threadId });
        providerId = typeof (thread as { providerId?: unknown })?.providerId === "string"
          ? (thread as { providerId: string }).providerId
          : null;
      } catch {
        return inactiveState();
      }
      if (providerId !== HARNESS_PROVIDER_ID) return inactiveState();
      const providerThreadId = await identityForThread(bb, threadId);
      const selectedModel = await selectedForThread(bb, threadId, normalizeModel(input.selectedModel));
      return resolveActualModel({
        providerId,
        providerThreadId,
        selectedModel,
        dataDir: process.env.BB_DATA_DIR ?? null,
      });
    },
  });
}
