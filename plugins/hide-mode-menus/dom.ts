import type { createSettings } from "./state.ts";

const footerSelector = "[data-new-thread-footer], [data-follow-up-composer-footer]";
const popupSelector = '[role="menu"], [role="listbox"], [role="dialog"], [data-radix-popper-content-wrapper]';
const reasoningGroupSelector = '[role="radiogroup"][aria-label]';
const marker = "data-bb-hide-mode-menus";
const sectionMarker = "data-bb-hide-mode-menus-section";
const agentLabels = new Set([
  "Agent options", "Agent-Optionen", "Opções do agente", "Opciones del agente", "Опции агента",
  "Параметри агента", "エージェントのオプション", "代理程式選項", "智能体选项", "에이전트 옵션",
]);
const modeLabels = new Set([
  "Permission mode", "Berechtigungsmodus", "Modo de permisos", "Modo de permissão", "Режим доступа",
  "Режим доступу", "权限模式", "権限モード", "權限模式", "권한 모드",
]);
const fullLabels = new Set([
  "Full Access", "Acceso total", "Acesso total", "Vollzugriff", "Повний доступ", "Полный доступ",
  "フルアクセス", "完全访问", "完整存取", "전체 액세스",
]);
const reasoningGroupLabels = new Set([
  "reasoning", "рассуждение", "denkaufwand", "razonamiento", "推論", "추론",
  "raciocínio", "міркування", "推理",
]);
const hiddenReasoningLabels = new Set([
  "none", "off", "low", "no extended thinking",
  "нет", "выкл", "выкл.", "низкое", "нон",
  "keine", "aus", "niedrig",
  "ninguno", "desactivado", "bajo",
  "なし", "オフ", "低",
  "없음", "끔", "낮음",
  "nenhum", "baixo",
  "немає", "вимк.", "низький",
  "无", "关", "無", "關",
]);

const normalize = (value: string | null | undefined) => value?.trim().toLowerCase() ?? "";
const label = (element: Element) => element.getAttribute("aria-label")?.trim() ?? "";
const fullAccess = (button: HTMLButtonElement) => button.classList.contains("text-warning-text")
  || fullLabels.has(button.title.trim()) || fullLabels.has(button.textContent?.trim() ?? "");

const isHiddenReasoningRadio = (button: Element) =>
  hiddenReasoningLabels.has(normalize(button.getAttribute("aria-label")))
  || hiddenReasoningLabels.has(normalize(button.textContent));

/** Tracks and restores original attributes for temporarily hidden DOM elements. */
function createAttributeTracker(attrs: readonly string[], markerValues: readonly string[]) {
  const touched = new Map<Element, (string | null)[]>();

  function restore(el: Element, previous: (string | null)[]) {
    attrs.forEach((name, i) => {
      const value = previous[i];
      if (value === null) el.removeAttribute(name);
      else el.setAttribute(name, value);
    });
    touched.delete(el);
  }

  function sync(nextHidden: Set<Element>) {
    for (const [el, previous] of touched) if (!nextHidden.has(el)) restore(el, previous);
    for (const el of nextHidden) {
      if (!touched.has(el)) touched.set(el, attrs.map((name) => el.getAttribute(name)));
      attrs.forEach((name, i) => {
        const target = markerValues[i];
        if (el.getAttribute(name) !== target) el.setAttribute(name, target);
      });
    }
  }

  function clear() {
    for (const [el, previous] of touched) restore(el, previous);
  }

  return { sync, clear };
}

export function mountMenus(document: Document, settings: ReturnType<typeof createSettings>, signal?: AbortSignal) {
  if (signal?.aborted) return () => {};
  const buttonTracker = createAttributeTracker([marker, "aria-hidden", "tabindex"], ["hidden", "true", "-1"]);
  const sectionTracker = createAttributeTracker([sectionMarker, "aria-hidden"], ["hidden", "true"]);
  let disposed = false;

  function refresh() {
    const { enabled, hideAgentOptions, hidePermissionMode, hideLowNoneReasoning,
      hideAdvisor, hideOrchestrator, onlyWhenFullAccess } = settings.get();
    const hideButtons = new Set<Element>();
    const hideSections = new Set<Element>();

    if (enabled && hideOrchestrator) {
      // OrchestratorToggle owns the whole split action (toggle + optional details arrow).
      for (const slot of document.querySelectorAll('[data-plugin-composer-action-plugin="oh-my-bb"] > [data-plugin-composer-action]')) {
        if (slot.querySelector('.orch-split > button.orch-toggle[aria-pressed]')) hideSections.add(slot);
      }
    }
    if (enabled && hideAdvisor) {
      // Plugin actions live outside the mode footer. Collapse just the switch's slot,
      // including its tooltip, not the Advisor banner or any sibling action.
      for (const slot of document.querySelectorAll('[data-plugin-composer-action-plugin="advisor"] > [data-plugin-composer-action]')) {
        if (slot.querySelector('button[role="switch"]:is([aria-label="Advisor on"], [aria-label="Advisor off"])')) {
          hideSections.add(slot);
        }
      }
    }

    if (enabled && (hideAgentOptions || hidePermissionMode)) {
      for (const footer of document.querySelectorAll(footerSelector)) {
        const buttons = [...footer.querySelectorAll<HTMLButtonElement>("button[aria-label]")].filter((button) => {
          const popup = button.closest(popupSelector);
          return button.closest(footerSelector) === footer && !(popup && footer.contains(popup));
        });
        if (onlyWhenFullAccess && !buttons.some((button) => modeLabels.has(label(button)) && fullAccess(button))) continue;
        for (const button of buttons) {
          if ((hideAgentOptions && agentLabels.has(label(button))) || (hidePermissionMode && modeLabels.has(label(button)))) {
            hideButtons.add(button);
          }
        }
      }
    }

    if (enabled && hideLowNoneReasoning) {
      for (const group of document.querySelectorAll(reasoningGroupSelector)) {
        if (!reasoningGroupLabels.has(normalize(label(group)))) continue;
        const radios = [...group.querySelectorAll<HTMLButtonElement>('button[role="radio"]')];
        let hiddenCount = 0;
        for (const radio of radios) {
          if (isHiddenReasoningRadio(radio)) {
            hideButtons.add(radio);
            hiddenCount += 1;
          }
        }
        if (radios.length > 0 && hiddenCount === radios.length) {
          const section = group.parentElement;
          if (section && section.children.length === 2 && section.children[1] === group
            && !section.querySelector("input, textarea, select")) {
            hideSections.add(section);
            const divider = section.previousElementSibling;
            if (divider && divider.classList.contains("border-t") && divider.childElementCount === 0
              && (divider.textContent?.trim() ?? "") === "") {
              hideSections.add(divider);
            }
          }
        }
      }
    }

    buttonTracker.sync(hideButtons);
    sectionTracker.sync(hideSections);
  }

  const observer = new MutationObserver(refresh);
  observer.observe(document.documentElement, {
    childList: true, subtree: true, characterData: true, attributes: true,
    attributeFilter: ["aria-label", "class", "title", "role", "data-state", "data-follow-up-composer-footer-visible"],
  });
  const unsubscribe = settings.subscribe(refresh);
  function dispose() {
    if (disposed) return;
    disposed = true;
    observer.disconnect();
    unsubscribe();
    signal?.removeEventListener("abort", dispose);
    buttonTracker.clear();
    sectionTracker.clear();
  }
  signal?.addEventListener("abort", dispose, { once: true });
  refresh();
  return dispose;
}
