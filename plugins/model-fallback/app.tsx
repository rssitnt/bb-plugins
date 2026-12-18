import { useCallback, useEffect, useMemo, useState } from "react";
import {
  definePluginApp,
  useRpc,
  useSettings,
} from "@get-bb/plugin-sdk/app";
import { fields } from "./fields.ts";
import { parseFallbackChain, previewChain } from "./models.ts";
import { rpcContract, type StatusResult } from "./contract.ts";
import "./app.css";

function stringValue(values: Record<string, unknown> | undefined, key: string): string {
  const value = values?.[key];
  if (typeof value === "string") return value;
  const fallback = fields[key]?.default;
  return typeof fallback === "string" ? fallback : "";
}

function boolValue(values: Record<string, unknown> | undefined, key: string): boolean {
  const value = values?.[key];
  if (typeof value === "boolean") return value;
  const fallback = fields[key]?.default;
  return fallback === true;
}

function SettingsSection() {
  const settingsState = useSettings();
  const rpc = useRpc<typeof rpcContract>();

  const values = settingsState.values;
  const enabled = boolValue(values, "enabled");
  const savedChain = stringValue(values, "fallbackChain");

  const [status, setStatus] = useState<StatusResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadStatus = useCallback(async () => {
    try {
      const result = await rpc.call("status.get", {});
      setStatus(result);
    } catch {
      setStatus(null);
    }
  }, [rpc]);

  useEffect(() => {
    void loadStatus();
  }, [loadStatus, savedChain, enabled]);

  const parsedChain = useMemo(() => parseFallbackChain(savedChain), [savedChain]);

  const providerPreviews = useMemo(() => {
    if (!status) return [];
    return status.providers
      .filter((provider) => provider.models.length > 0 || Boolean(provider.error))
      .map((provider) => ({
        providerId: provider.providerId,
        displayName: provider.displayName,
        error: provider.error,
        preview: provider.error ? [] : previewChain(parsedChain, provider.models),
      }))
      .filter((item) => Boolean(item.error) || item.preview.some((entry) => entry.matched));
  }, [parsedChain, status]);

  async function clearHistory() {
    setError(null);
    try {
      await rpc.call("history.clear", {});
      await loadStatus();
    } catch {
      setError("Не удалось очистить журнал.");
    }
  }

  const history = status?.history ?? [];

  return (
    <div
      className="mfs-root"
      data-model-fallback-settings=""
      data-bb-i18n-skip=""
      translate="no"
    >
      {error ? <p className="mfs-error" role="alert">{error}</p> : null}

      <section className="mfs-card" data-mf-preview="">
        <div className="mfs-card-header">
          <h3 className="mfs-title">Предпросмотр цепочки по провайдерам</h3>
          {!enabled ? (
            <span className="mfs-badge" data-mf-disabled-badge="">Автопереключение выключено</span>
          ) : null}
        </div>
        {status === null ? (
          <p className="mfs-hint">Загрузка каталога провайдеров…</p>
        ) : null}
        {status !== null && parsedChain.length === 0 ? (
          <p className="mfs-hint">Список запасных моделей пуст.</p>
        ) : null}
        {status !== null && parsedChain.length > 0 && providerPreviews.length === 0 ? (
          <p className="mfs-hint">Ни в одном провайдере нет совпадений для этой цепочки.</p>
        ) : null}
        {providerPreviews.map((item) => (
          <div
            key={item.providerId}
            className="mfs-preview-provider"
            data-mf-preview-provider={item.providerId}
          >
            <span className="mfs-preview-provider-name">{item.displayName}</span>
            {item.error ? (
              <span className="mfs-error">{item.error}</span>
            ) : (
              <ol className="mfs-preview-list">
                {item.preview.map((entry, index) => (
                  <li key={`${entry.query}-${index}`} className="mfs-preview-item">
                    <span className="mfs-preview-query">{entry.query}</span>
                    <span className={`mfs-badge${entry.matched ? " is-matched" : ""}`}>
                      {entry.matched ? (entry.displayName ?? entry.modelId) : "не найдена"}
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>
        ))}
      </section>

      <section className="mfs-card">
        <div className="mfs-card-header">
          <h3 className="mfs-title">Журнал переключений</h3>
          <button
            type="button"
            className="mfs-button"
            data-mf-action="clear-history"
            onClick={() => void clearHistory()}
            disabled={history.length === 0}
          >
            Очистить журнал
          </button>
        </div>
        {history.length > 0 ? (
          <ul className="mfs-journal">
            {[...history].reverse().map((entry, index) => (
              <li key={`${entry.at}-${index}`} className="mfs-journal-item">
                <span className="mfs-journal-time">
                  {new Date(entry.at).toLocaleString("ru-RU")}
                </span>
                <span className="mfs-journal-models">
                  {entry.fromModel} → {entry.toModel}
                </span>
                <span className="mfs-journal-reason">{entry.reason}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mfs-hint">Пока переключений не было.</p>
        )}
      </section>
    </div>
  );
}

export default definePluginApp((app) => {
  app.slots.settingsSection({
    id: "model-fallback-settings",
    component: SettingsSection,
  });
});
