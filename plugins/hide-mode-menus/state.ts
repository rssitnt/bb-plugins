export const defaults = Object.freeze({
  enabled: true,
  hideAgentOptions: true,
  hidePermissionMode: true,
  hideLowNoneReasoning: true,
  hideAdvisor: true,
  hideOrchestrator: true,
  onlyWhenFullAccess: false,
});

type Key = keyof typeof defaults;
type Settings = Readonly<Record<Key, boolean>>;
const keys = Object.keys(defaults) as Key[];

export function resolveSettings(values?: Record<string, unknown> | null): Settings {
  const resolved: Record<Key, boolean> = { ...defaults };
  for (const key of keys) {
    const value = values?.[key];
    if (typeof value === "boolean") resolved[key] = value;
  }
  return resolved;
}

export function createSettings() {
  let current: Settings = defaults;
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
