export type ErrorTimelineRow = { id?: unknown; title?: unknown; detail?: unknown };
export type ErrorTimelineLoader = (threadId: string) => Promise<readonly ErrorTimelineRow[]>;

let activeLoader: ErrorTimelineLoader | null = null;
const listeners = new Set<() => void>();

export function setErrorTimelineLoader(loader: ErrorTimelineLoader | null) {
  if (activeLoader === loader) return;
  activeLoader = loader;
  for (const listener of listeners) listener();
}

export function subscribeErrorTimelineLoader(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function loadErrorTimeline(threadId: string) {
  return activeLoader ? activeLoader(threadId) : Promise.resolve([]);
}
