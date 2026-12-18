export const defaults = Object.freeze({
  enabled: true,
  showDetailsButton: true,
  adminContact: "",
});

export type Settings = {
  readonly enabled: boolean;
  readonly showDetailsButton: boolean;
  readonly adminContact: string;
};

const keys = Object.keys(defaults) as (keyof Settings)[];

function sanitize(key: keyof Settings, value: unknown): boolean | string {
  const fallback = defaults[key];
  if (typeof fallback === "boolean") return typeof value === "boolean" ? value : fallback;
  if (typeof value !== "string") return fallback;
  return value.trim();
}

export function resolveSettings(values?: Record<string, unknown> | null): Settings {
  const resolved: Record<keyof Settings, boolean | string> = { ...defaults };
  for (const key of keys) {
    if (values && key in values) resolved[key] = sanitize(key, values[key]);
  }
  return resolved as Settings;
}

export function createSettings() {
  let current: Settings = resolveSettings(defaults);
  const listeners = new Set<() => void>();
  return {
    get: () => current,
    set(values?: Record<string, unknown> | null) {
      const next = resolveSettings(values);
      if (keys.every((key) => next[key] === current[key])) return;
      current = next;
      for (const listener of listeners) listener();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}
