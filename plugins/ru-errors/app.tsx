import { useEffect, useLayoutEffect } from "react";
import { definePluginApp, useSdk, useSettings } from "@get-bb/plugin-sdk/app";
import { fields } from "./fields.ts";
import { Preview } from "./preview.tsx";
import { mountErrors } from "./dom.ts";
import { loadErrorTimeline, setErrorTimelineLoader } from "./loader.ts";
import { createSettings } from "./state.ts";
import "./app.css";

const settings = createSettings();

function stringValue(values: Record<string, unknown> | undefined, key: "adminContact"): string {
  const value = values?.[key];
  if (typeof value === "string") return value;
  const fallback = fields[key]?.default;
  return typeof fallback === "string" ? fallback : "";
}

function SettingsSync() {
  const { values, isLoading } = useSettings();
  const sdk = useSdk();
  // The SDK can update values in place. The store compares individual fields before notifying.
  useLayoutEffect(() => {
    settings.set(isLoading ? undefined : values);
  }, [isLoading, values]);
  useEffect(() => {
    setErrorTimelineLoader(async (threadId) => (await sdk.threads.timeline({ threadId })).rows);
    return () => setErrorTimelineLoader(null);
  }, [sdk]);
  return null;
}

function SettingsPreview() {
  const { values } = useSettings();
  const checked = (key: string) => (values?.[key] ?? fields[key]?.default) === true;
  const adminContact = stringValue(values, "adminContact");
  return (
    <div data-ru-errors-settings="" className="bb-ru-errors-settings" data-bb-i18n-skip="" translate="no">
      <Preview checked={checked} adminContact={adminContact} />
    </div>
  );
}

export default definePluginApp((app) => {
  app.slots.settingsSection({ id: "ru-errors-settings", component: SettingsPreview });
  app.contentScripts.register({
    id: "ru-errors",
    mount({ signal }) {
      return mountErrors(document, settings, signal, { loadTimeline: loadErrorTimeline });
    },
  });
  app.slots.experimental_appOverlay({ id: "ru-errors-sync", component: SettingsSync });
});
