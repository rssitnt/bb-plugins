import { useEffect, useState } from "react";
import { definePluginApp, experimental_useThread, useComposer, useRpc, useSettings } from "@get-bb/plugin-sdk/app";
import type { ActualModelResult } from "./contract.ts";
import type { rpcContract } from "./contract.ts";
import { bannerText, isDismissed, isModelMismatch } from "./labels.ts";
import "./app.css";

export const ACTUAL_MODEL_POLL_MS = 4000;
const HARNESS_PROVIDER_ID = "bb-harness";

type Dismissal = { threadId: string; actualModelKey: string };

function ActualModelBanner() {
  const composer = useComposer();
  const { values, isLoading } = useSettings();
  const rpc = useRpc<typeof rpcContract>();
  const scope = composer.scope;
  const threadId = scope.kind === "thread" || scope.kind === "queued-message" ? scope.threadId : null;
  const threadState = experimental_useThread(threadId ?? "");
  const threadStatus = threadState.status === "ready" ? threadState.thread.status : null;
  const enabled = !isLoading && values?.enabled !== false;
  const selection = composer.selection;
  const selectedModel = selection?.providerId === HARNESS_PROVIDER_ID && typeof selection.model === "string"
    && selection.model.trim() !== ""
    ? selection.model.trim()
    : null;
  const running = composer.isRunning
    || threadStatus === "active" || threadStatus === "starting" || threadStatus === "stopping";

  const [result, setResult] = useState<{ threadId: string; state: ActualModelResult } | null>(null);
  const [dismissed, setDismissed] = useState<Dismissal | null>(null);

  useEffect(() => {
    if (!enabled || !threadId) {
      setResult(null);
      return;
    }
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = async () => {
      let next: ActualModelResult | null = null;
      try {
        next = await rpc.call("actualModel.get", {
          threadId,
          ...(selectedModel ? { selectedModel } : {}),
        });
      } catch {
        next = null;
      }
      if (disposed) return;
      setResult(next ? { threadId, state: next } : null);
      // Poll only while the thread is running; idle threads make zero polls.
      if (running) {
        timer = setTimeout(() => { void load(); }, ACTUAL_MODEL_POLL_MS);
      }
    };
    void load();
    return () => {
      disposed = true;
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [enabled, threadId, selectedModel, running, rpc]);

  const state = result && result.threadId === threadId ? result.state : null;
  const actualModelKey = state?.active === true ? state.actualModelKey : null;

  // Dismissal is valid only for the same thread and actual model. Any change
  // of the actual model (including return to the selected one) resets it.
  useEffect(() => {
    if (!dismissed) return;
    if (dismissed.threadId !== threadId) {
      setDismissed(null);
      return;
    }
    if (actualModelKey !== null && actualModelKey !== dismissed.actualModelKey) {
      setDismissed(null);
    }
  }, [threadId, actualModelKey, dismissed]);

  if (!enabled || !threadId || !state || !actualModelKey || state.active !== true) return null;
  const selected = state.selectedModel ?? selectedModel;
  if (!isModelMismatch(selected, actualModelKey)) return null;
  if (!selected || isDismissed(dismissed, threadId, actualModelKey)) return null;

  return (
    <div className="amb-banner" role="status" data-amb-banner="">
      <span className="amb-banner-dot" aria-hidden="true">!</span>
      <span className="amb-banner-text">{bannerText(selected, actualModelKey)}</span>
      <button
        type="button"
        className="amb-banner-close"
        aria-label="Скрыть предупреждение о модели"
        onClick={() => setDismissed({ threadId, actualModelKey })}
      >
        ×
      </button>
    </div>
  );
}

export default definePluginApp((app) => {
  app.composer.customize({
    id: "actual-model-banner",
    scopes: ["thread"],
    banners: [{ id: "actual-model-banner", chrome: "bare", component: ActualModelBanner }],
  });
});
