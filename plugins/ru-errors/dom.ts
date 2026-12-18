import type { createSettings } from "./state.ts";
import { joinDetails, translateError, type MessageOptions } from "./rules.ts";
import { subscribeErrorTimelineLoader, type ErrorTimelineLoader, type ErrorTimelineRow } from "./loader.ts";

const ROW_SELECTOR = '[data-timeline-row-id*=":error:"]';
const TOAST_SELECTOR = ".bb-app-toast";
const HIDDEN_ATTR = "data-ru-errors-hidden";
const UI_ATTR = "data-ru-errors-ui";
const PROTECTED_SELECTOR = [
  "[data-markdown-preview]",
  "[data-message-column]",
  "[data-timeline-file-diff]",
  "[data-queued-message-row]",
  "[data-prompt-mention]",
  "[data-bb-i18n-skip]",
  "textarea",
  "input",
  "select",
  "[contenteditable]:not([contenteditable=\"false\"])",
  ".cm-editor",
  ".monaco-editor",
].join(",");

type HiddenNode = { element: Element; previous: string | null };

type Entry = {
  root: Element;
  hidden: HiddenNode[];
  ui: HTMLElement;
  signature: string;
  disconnect: () => void;
};

type Candidate = {
  root: Element;
  kind: "row" | "toast";
  hideEls: Element[];
  message: string;
  details: string;
  signature: string;
};

function isInsidePluginUi(node: Node): boolean {
  const element = node instanceof Element ? node : node.parentElement;
  return Boolean(element?.closest(`[${UI_ATTR}]`));
}

function isProtected(element: Element): boolean {
  return Boolean(element.closest(PROTECTED_SELECTOR)) || isInsidePluginUi(element);
}

function cleanText(value: string | null | undefined): string {
  return (value ?? "").replace(/\s+/g, " ").trim();
}

function stripDecorations(text: string): string {
  return text
    .replace(/\s*\((?:error|ошибка)\)\s*$/i, "")
    .replace(/\s+error\s*$/i, (match, offset, whole) =>
      /[\u0400-\u04FF]/.test(whole) && !/[A-Za-z]{2,}/.test(whole.slice(0, offset)) ? "" : match)
    .trim();
}

function textFromElement(element: Element | null): string {
  if (!element) return "";
  const attr = cleanText(element.getAttribute("title"));
  return attr || cleanText(element.textContent);
}

function makePluginElement<K extends keyof HTMLElementTagNameMap>(tag: K, className: string): HTMLElementTagNameMap[K] {
  const element = document.createElement(tag);
  element.className = className;
  element.setAttribute(UI_ATTR, "");
  element.setAttribute("data-bb-i18n-skip", "");
  element.setAttribute("translate", "no");
  return element;
}

function findRowParts(root: Element): { titleEl: Element | null; hideEls: Element[]; titleText: string; detailText: string } {
  const titleCandidates = [...root.querySelectorAll("span[title]")]
    .filter((el) => !isProtected(el) && cleanText(el.getAttribute("title")) !== "");
  const titleEl = titleCandidates[0] ?? null;
  const preElements = [...root.querySelectorAll("pre")].filter((el) => !isInsidePluginUi(el));
  const hideEls: Element[] = [];
  const detailParts: string[] = [];
  for (const pre of preElements) {
    const scroll = pre.closest("[data-detail-scroll]");
    const target = scroll && root.contains(scroll) ? scroll : pre;
    if (root.contains(target) && !hideEls.includes(target)) hideEls.push(target);
    const text = cleanText(pre.textContent);
    if (text) detailParts.push(text);
  }
  return { titleEl, hideEls, titleText: textFromElement(titleEl), detailText: detailParts.join("\n") };
}

function hasErrorToastMarker(toast: Element): boolean {
  const type = toast.getAttribute("data-type")?.toLowerCase();
  const tone = toast.getAttribute("data-tone")?.toLowerCase();
  if (type && type !== "error") return false;
  if (tone && tone !== "error") return false;
  if (type === "error" || tone === "error") return true;
  if (toast.matches('[data-icon="AlertCircle"], [data-icon="CircleX"], [data-icon="error"], [data-icon="CircleAlert"]')) return true;
  return Boolean(toast.querySelector('[data-icon="AlertCircle"], [data-icon="CircleX"], [data-icon="error"], [data-icon="CircleAlert"], [data-tone="error"]')
    || toast.querySelector('svg[data-icon*="Alert"], svg[data-icon*="CircleX"]'));
}

function collectCandidate(root: Element, kind: "row" | "toast", options: MessageOptions, remote?: RemoteInfo): Candidate | null {
  if (isProtected(root)) return null;
  let hideEls: Element[];
  let titleText: string;
  let detailText: string;
  let rawTitle: string;
  let rawDetail: string;

  if (kind === "row") {
    const parts = findRowParts(root);
    rawTitle = (remote?.title || parts.titleText).trim();
    rawDetail = (remote?.detail || parts.detailText).trim();
    titleText = stripDecorations(rawTitle);
    detailText = stripDecorations(rawDetail);
    hideEls = [...parts.hideEls];
    if (parts.titleEl) hideEls.unshift(parts.titleEl);
    if (!titleText && !detailText) return null;
  } else {
    const titleEl = root.querySelector('[data-testid="app-toast-title"]');
    const descriptionEl = root.querySelector('[data-testid="app-toast-description"]');
    const usableTitle = titleEl && !isInsidePluginUi(titleEl) ? titleEl : null;
    const usableDescription = descriptionEl && !isInsidePluginUi(descriptionEl) ? descriptionEl : null;
    titleText = cleanText(usableTitle?.textContent);
    detailText = cleanText(usableDescription?.textContent);
    if (!titleText && !detailText) return null;
    rawTitle = titleText;
    rawDetail = detailText;
    if (!hasErrorToastMarker(root)) return null;
    const combined = `${titleText}\n${detailText}`;
    if (!translateError(combined, options)) return null;
    hideEls = [usableTitle, usableDescription].filter((el): el is Element => Boolean(el));
  }

  const combined = [titleText, detailText].filter(Boolean).join("\n");
  const match = translateError(combined, options);
  if (!match) return null;

  const details = joinDetails([rawTitle, rawDetail]);
  return {
    root,
    kind,
    hideEls,
    message: match.message,
    details,
    signature: `${kind}\u0000${match.message}\u0000${details}\u0000${hideEls.length}`,
  };
}

function createUi(root: Element, candidate: Candidate, showDetails: boolean): { ui: HTMLElement; disconnect: () => void } {
  const ui = makePluginElement("div", "bb-ru-errors");
  ui.setAttribute("data-ru-errors-root", "");
  ui.setAttribute("data-ru-errors-kind", candidate.kind);

  const message = makePluginElement("div", "bb-ru-errors-message");
  message.textContent = candidate.message;
  ui.append(message);

  let disconnect = () => {};
  if (showDetails && candidate.details) {
    const toolbar = makePluginElement("div", "bb-ru-errors-actions");
    const button = makePluginElement("button", "bb-ru-errors-toggle");
    button.type = "button";
    button.setAttribute("aria-expanded", "false");
    button.textContent = "Подробности";

    const details = makePluginElement("pre", "bb-ru-errors-details");
    details.hidden = true;
    details.textContent = candidate.details;

    const onClick = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const open = button.getAttribute("aria-expanded") !== "true";
      button.setAttribute("aria-expanded", String(open));
      button.textContent = open ? "Скрыть подробности" : "Подробности";
      details.hidden = !open;
    };
    button.addEventListener("click", onClick);
    toolbar.append(button);
    ui.append(toolbar, details);
    disconnect = () => {
      button.removeEventListener("click", onClick);
    };
  }

  root.append(ui);
  return { ui, disconnect };
}

function restoreEntry(entry: Entry): void {
  entry.disconnect();
  for (const hidden of entry.hidden) {
    if (hidden.previous === null) hidden.element.removeAttribute(HIDDEN_ATTR);
    else hidden.element.setAttribute(HIDDEN_ATTR, hidden.previous);
  }
  entry.ui.remove();
}

type RemoteInfo = { title?: string; detail?: string };
export type { ErrorTimelineLoader, ErrorTimelineRow };

type SettingsStore = ReturnType<typeof createSettings>;

export function mountErrors(doc: Document, settings: SettingsStore, signal?: AbortSignal, options?: { loadTimeline?: (threadId: string) => Promise<readonly ErrorTimelineRow[]> }) {
  if (signal?.aborted) return () => {};
  const entries = new Map<Element, Entry>();
  const remote = new Map<string, RemoteInfo>();
  const requestedRows = new Set<string>();
  const inFlight = new Set<string>();
  const failedRows = new Set<string>();
  let disposed = false;
  let queued = false;
  let generation = 0;

  function restoreAll() {
    for (const entry of entries.values()) restoreEntry(entry);
    entries.clear();
  }

  function threadIdFromLocation(errorRows: readonly Element[]): string | null {
    const match = /\/threads\/([^/?#]+)/.exec(doc.defaultView?.location?.pathname ?? "");
    if (match?.[1]) return match[1];
    const id = errorRows[0]?.getAttribute("data-timeline-row-id") ?? "";
    return /^([^:]+):error:/.exec(id)?.[1] ?? null;
  }

  function requestRemote(rowElements: readonly Element[]): void {
    const loader = options?.loadTimeline;
    if (!loader) return;
    const threadId = threadIdFromLocation(rowElements);
    if (!threadId) return;
    const missing = rowElements.some((row) => {
      const id = row.getAttribute("data-timeline-row-id") ?? "";
      return !remote.has(id) && !requestedRows.has(id) && !failedRows.has(id);
    });
    if (!missing || inFlight.has(threadId)) return;
    inFlight.add(threadId);
    const requestedGeneration = generation;
    const ids = rowElements.map((row) => row.getAttribute("data-timeline-row-id") ?? "");
    for (const id of ids) requestedRows.add(id);
    loader(threadId).then(
      (rows) => {
        if (disposed || requestedGeneration !== generation) return;
        for (const row of rows) {
          if (typeof row?.id !== "string") continue;
          remote.set(row.id, {
            title: typeof row.title === "string" ? row.title : undefined,
            detail: typeof row.detail === "string" ? row.detail : undefined,
          });
        }
        for (const id of ids) if (!remote.has(id)) failedRows.add(id);
      },
      () => {
        if (disposed || requestedGeneration !== generation) return;
        for (const id of ids) failedRows.add(id);
      },
    ).finally(() => {
      inFlight.delete(threadId);
      if (!disposed && settings.get().enabled) schedule();
    });
  }

  function refresh() {
    queued = false;
    if (disposed) return;
    const current = settings.get();
    const { enabled, showDetailsButton, adminContact } = current;
    const options: MessageOptions = { adminContact };
    if (!enabled) {
      generation += 1;
      remote.clear();
      requestedRows.clear();
      failedRows.clear();
      restoreAll();
      return;
    }

    const errorRows = [...doc.querySelectorAll(ROW_SELECTOR)].filter((row): row is Element => row instanceof Element);
    requestRemote(errorRows);
    const candidates = new Map<Element, Candidate>();
    for (const row of errorRows) {
      const id = row.getAttribute("data-timeline-row-id") ?? "";
      const candidate = collectCandidate(row, "row", options, remote.get(id));
      if (candidate) candidates.set(row, candidate);
    }
    for (const toast of doc.querySelectorAll(TOAST_SELECTOR)) {
      if (!(toast instanceof Element)) continue;
      if ([...candidates.keys()].some((root) => root !== toast && root.contains(toast))) continue;
      const candidate = collectCandidate(toast, "toast", options);
      if (candidate) candidates.set(toast, candidate);
    }

    for (const [root, entry] of [...entries]) {
      const candidate = candidates.get(root);
      const expectedSignature = candidate ? `${candidate.signature}\u0000${showDetailsButton}` : "";
      const stillValid = Boolean(candidate)
        && entry.signature === expectedSignature
        && entry.ui.isConnected
        && root.contains(entry.ui)
        && entry.hidden.every(({ element }) => element.isConnected)
        && entry.hidden.every(({ element }) => element.getAttribute(HIDDEN_ATTR) === "1");
      if (!stillValid) {
        restoreEntry(entry);
        entries.delete(root);
      }
    }

    for (const [root, candidate] of candidates) {
      if (entries.has(root)) continue;
      const hiddenNodes = candidate.hideEls
        .filter((element) => !isProtected(element))
        .map((element) => ({ element, previous: element.getAttribute(HIDDEN_ATTR) }));
      for (const { element } of hiddenNodes) element.setAttribute(HIDDEN_ATTR, "1");
      const { ui, disconnect } = createUi(root, candidate, showDetailsButton);
      entries.set(root, {
        root,
        hidden: hiddenNodes,
        ui,
        signature: `${candidate.signature}\u0000${showDetailsButton}`,
        disconnect,
      });
    }
  }

  function schedule() {
    if (queued || disposed) return;
    queued = true;
    queueMicrotask(refresh);
  }

  const observer = new MutationObserver((records) => {
    if (disposed) return;
    if (records.every((record) => isInsidePluginUi(record.target))) return;
    schedule();
  });
  observer.observe(doc.documentElement ?? doc.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
  });

  const unsubscribe = settings.subscribe(refresh);
  const unsubscribeLoader = subscribeErrorTimelineLoader(() => {
    if (disposed) return;
    generation += 1;
    remote.clear();
    requestedRows.clear();
    failedRows.clear();
    schedule();
  });
  function dispose() {
    if (disposed) return;
    disposed = true;
    generation += 1;
    observer.disconnect();
    unsubscribe();
    unsubscribeLoader();
    signal?.removeEventListener("abort", dispose);
    restoreAll();
  }
  signal?.addEventListener("abort", dispose, { once: true });
  refresh();
  return dispose;
}
