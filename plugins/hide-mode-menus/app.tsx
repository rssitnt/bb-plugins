// Grouped settings and overlay adapted from n30g30/bb-plugin-minus 0.2.1 (MIT), see LICENSE-Minus.
import { useEffect, useLayoutEffect, useState } from "react";
import { definePluginApp, experimental_usePluginId, useSdk, useSettings } from "@get-bb/plugin-sdk/app";
import { fields, groups } from "./fields.ts";
import { Preview } from "./preview.tsx";
import { buildCss } from "./rules.ts";
import { mountQueueCollapse } from "./collapse-queue.ts";
import { mountToolGrouping } from "./group-tools.ts";
import "./app.css";
import { mountMenus } from "./dom.ts";
import { createSettings } from "./state.ts";

const settings = createSettings();

function SettingsSync() {
  const { values, isLoading } = useSettings();
  // The SDK can update values in place. The store compares individual fields before notifying.
  useLayoutEffect(() => {
    settings.set(isLoading ? undefined : values);
  });
  const sdk = useSdk();
  const enabled = (key: string) => !isLoading && values?.enabled !== false
    && (values?.[key] ?? fields[key]?.default) === true;
  const tools = enabled("collapseToolCalls");
  const queue = enabled("collapseQueue");
  useEffect(() => {
    if (tools) return mountToolGrouping(async threadId =>
      (await sdk.threads.timeline({ threadId, deferContent: "true" })).rows);
  }, [tools, sdk]);
  useEffect(() => queue ? mountQueueCollapse() : undefined, [queue]);
  return <style>{buildCss(experimental_usePluginId(), enabled)}</style>;
}

function GroupedSettings() {
  const { values, isLoading } = useSettings();
  const pluginId = experimental_usePluginId();
  const sdk = useSdk();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(false);
  async function update(key: string, value: boolean) {
    setSaving(true);
    setError(false);
    try {
      await sdk.plugins.updateSettings({ pluginId, values: { [key]: value } });
    } catch {
      setError(true);
    } finally {
      setSaving(false);
    }
  }
  return <div data-hmm-settings="" className="space-y-6" translate="no">
    {error && <p role="alert">Не удалось сохранить настройку. Попробуйте ещё раз.</p>}
    <Preview checked={key => (values?.[key] ?? fields[key].default) === true} update={update} busy={saving || isLoading} />
    {groups.map(group => <section key={group.title} className="space-y-3">
      <h2 className="text-sm font-medium text-foreground">{group.title}</h2>
      <div className="space-y-4 rounded-md border border-border bg-surface-recessed/70 px-3 py-3">
        {group.keys.map(key => {
          const field = fields[key];
          const checked = (values?.[key] ?? field.default) === true;
          return <div key={key} className="flex items-center justify-between gap-5">
            <div className="min-w-0 flex-1 text-sm">
              <p>{field.label}</p>
              <p className="text-muted-foreground text-xs">{field.description}</p>
            </div>
            <button type="button" role="switch" aria-label={field.label} aria-checked={checked}
              data-hmm-key={key} disabled={saving || isLoading} onClick={() => update(key, !checked)}>
              <span aria-hidden="true" />
            </button>
          </div>;
        })}
      </div>
    </section>)}
  </div>;
}

export default definePluginApp((app) => {
  app.slots.settingsSection({ id: "grouped-settings", component: GroupedSettings });
  app.contentScripts.register({
    id: "hide-mode-menus",
    mount({ signal }) {
      return mountMenus(document, settings, signal);
    },
  });
  app.slots.experimental_appOverlay({ id: "hide-mode-menus-settings", component: SettingsSync });
});
