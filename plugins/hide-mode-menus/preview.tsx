import { useState, type ReactNode } from "react";
import { fields } from "./fields.ts";

const icons = {
  panel: "M3 4h18v16H3z M9 4v16", back: "M8 6l-6 6 6 6 M16 6l6 6-6 6",
  branch: "M6 4v11 M4 18a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M16 6a2 2 0 1 0 4 0a2 2 0 1 0-4 0 M18 8q0 7-10 8",
  folder: "M2 5h8l2 3h10v12H2z", close: "M6 6l12 12M6 18L18 6",
  more: "M4 12h1m6 0h1m6 0h1", plus: "M4 12h16M12 4v16", down: "M5 9l7 7 7-7",
  copy: "M8 8h12v13H8z M4 16H3V3h12v1", send: "M12 20V4m-7 7 7-7 7 7",
  mic: "M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0zM5 11a7 7 0 0 0 14 0M12 18v4",
  spark: "M12 2q0 10 10 10-10 0-10 10 0-10-10-10 10 0 10-10z",
  nav: "M4 6h16M8 12h12M6 18h14", edit: "M4 16L17 3l4 4L8 20l-5 1zM14 6l4 4",
  right: "M3 4h18v16H3z M15 4v16", open: "M10 5H4v15h15v-6M13 3h8v8M21 3L10 14",
};
function icon(name: keyof typeof icons) {
  return <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor"
    strokeWidth={name === "more" ? 3 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={icons[name]} />
  </svg>;
}

type Props = { checked: (key: string) => boolean; update: (key: string, value: boolean) => void; busy: boolean };

function headerIcon(kind: "focus-board" | "forage" | "rewind" | "session-log" | "ultragoal" | "context" | "right") {
  const common = { viewBox: "0 0 24 24", width: "15", height: "15", "aria-hidden": "true" } as const;
  if (kind === "focus-board") return <svg viewBox="0 0 24 24" width="15" height="15" fill="none" aria-hidden="true">
    <path d="M2 3H6.5V21H2Z" fill="currentColor" opacity=".55" />
    <path d="M17.5 3H22V17.5H17.5Z" fill="currentColor" opacity=".55" />
    <path fillRule="evenodd" clipRule="evenodd" fill="currentColor"
      d="M8.75 3H15.25V21H8.75Z M11.15 9H12.85A1 1 0 0 1 13.85 10V14A1 1 0 0 1 12.85 15H11.15A1 1 0 0 1 10.15 14V10A1 1 0 0 1 11.15 9Z" />
  </svg>;
  if (kind === "forage") return <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M6 18C5.5 11 10 4.8 20 4c-.8 10-7 14.5-14 14Z" />
    <path d="M6 18 14.5 9.5" />
    <path d="M6 18 3 21" />
  </svg>;
  if (kind === "rewind") return <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8" />
    <path d="M21 3v5h-5" />
  </svg>;
  if (kind === "session-log") return <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
    <path d="M4 5h2M9 5h11M4 12h2M9 12h11M4 19h2M9 19h11" />
  </svg>;
  if (kind === "ultragoal") return <svg viewBox="0 0 160 61" width="18" height="15" fill="currentColor" aria-hidden="true">
    <path d="M130.75.385c5.428 0 10.297 2.81 13.011 7.511l14.214 24.618-.013-.005c2.599 4.504 2.707 9.932.28 14.513-2.618 4.944-7.862 8.015-13.679 8.015h-31.811c-.452 0-.873-.242-1.103-.637a1.268 1.268 0 0 1 0-1.274l3.919-6.78c.223-.394.65-.636 1.102-.636h28.288a5.622 5.622 0 0 0 4.925-2.849 5.615 5.615 0 0 0 0-5.69l-14.214-24.617a5.621 5.621 0 0 0-4.925-2.848 5.621 5.621 0 0 0-4.925 2.848l-14.214 24.618a6.267 6.267 0 0 0-.319.643.998.998 0 0 1-.069.14L101.724 54.4l-.823 1.313-2.529 4.39a1.27 1.27 0 0 1-1.103.636h-7.83c-.452 0-.873-.242-1.102-.637-.23-.394-.23-.879 0-1.274l2.188-3.791H66.803c-3.32 0-6.454-1.122-8.818-3.167a17.141 17.141 0 0 1-3.394-3.96 1.261 1.261 0 0 1-.091-.137L34.2 12.573a5.622 5.622 0 0 0-4.925-2.849 5.621 5.621 0 0 0-4.924 2.85L10.137 37.19a5.615 5.615 0 0 0 0 5.69 5.63 5.63 0 0 0 4.925 2.841h29.862a1.276 1.276 0 0 1 1.102 1.912l-3.912 6.778a1.27 1.27 0 0 1-1.102.638H14.495c-3.32 0-6.454-1.128-8.817-3.173-5.906-5.104-7.36-12.883-3.62-19.363L16.267 7.89C18.872 3.385 23.517.583 28.697.39c.184-.006.356-.006.534-.006 5.378 0 10.45 3.007 13.246 7.85l12.986 22.372L68.58 7.891C71.186 3.385 75.83.582 81.01.39c.185-.006.358-.006.536-.006 4.453 0 8.71 2.039 11.672 5.588.337.407.388.98.127 1.446l-3.765 6.6a1.268 1.268 0 0 1-2.205.006l-.847-1.465a5.623 5.623 0 0 0-4.926-2.848 5.622 5.622 0 0 0-4.924 2.848L62.464 37.18a5.614 5.614 0 0 0 0 5.689 5.628 5.628 0 0 0 4.925 2.842H95.91L117.76 7.87c2.714-4.683 7.575-7.486 12.99-7.486Z" />
  </svg>;
  if (kind === "context") return <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="6" height="6" rx="1" />
    <path d="M13 5h8M13 9h5" />
    <rect x="3" y="14" width="6" height="6" rx="1" />
    <path d="M13 15h8M13 19h5" />
  </svg>;
  return <svg {...common} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="4" width="18" height="16" rx="3" />
    <path d="M15 4v16" />
    <path d="M18 9h.01M18 12h.01" />
  </svg>;
}

export function Preview({ checked, update, busy }: Props) {
  const [clean, setClean] = useState(false);
  const [full, setFull] = useState(true);
  const [hint, setHint] = useState("");
  const enabled = checked("enabled");
  const active = (key: string) => enabled && checked(key);
  const modelHidden = active("hideModelSelector");
  const menuAllowed = !checked("onlyWhenFullAccess") || full;
  function item(key: string, content: ReactNode, result?: ReactNode) {
    const selected = checked(key);
    const global = key === "enabled" || key === "onlyWhenFullAccess";
    const nested = key === "hidePromptProviderIcon" || key === "hideLowNoneReasoning";
    const mode = key === "hideAgentOptions" || key === "hidePermissionMode";
    const blocked = (nested && modelHidden) || (mode && !menuAllowed);
    const hidden = active(key) && (!mode || menuAllowed);
    if (clean && !global) {
      if (nested && modelHidden) return null;
      if (hidden && !result) return null;
      return <span className="pv-item" data-preview-result={key}>{hidden ? result : content}</span>;
    }
    const state = global ? (selected ? "Включено" : "Выключено") : result
      ? (selected ? "Свёрнуто" : "Развёрнуто") : selected ? "Скрыто" : "Видно";
    const note = global ? "" : !enabled ? " · Скрытие выключено" : blocked
      ? nested ? " · Меню модели скрыто" : " · Нет полного доступа" : "";
    const title = `${fields[key].label} · ${state}${note}`;
    return <button type="button" className="pv-item" data-preview-key={key} key={key}
      data-effect={global ? "option" : result ? "fold" : "hide"} title={title}
      aria-label={`Макет: ${fields[key].label}`} aria-pressed={selected} aria-disabled={busy}
      onMouseEnter={() => setHint(key)} onFocus={() => setHint(key)}
      onClick={() => { if (!busy) { setHint(key); update(key, !selected); } }}>
      {selected && result ? result : content}
    </button>;
  }
  return <div className="hmm-pv" data-clean={clean}>
    <div className="pv-row pv-top">
      <strong>Предпросмотр</strong>
      <div className="pv-tabs">
        <button type="button" aria-pressed={!clean} onClick={() => setClean(false)}>Настроить</button>
        <button type="button" aria-pressed={clean} onClick={() => setClean(true)}>Результат</button>
      </div>
    </div>
    <p className="pv-help">{clean ? "Так будет выглядеть пример чата. Вернитесь в «Настроить», чтобы изменить его."
      : enabled ? "Нажмите на элемент, чтобы скрыть или вернуть его. Пунктиром отмечено скрытое."
      : "Скрытие выключено. Вы можете настроить элементы заранее и включить скрытие позже."}</p>
    <div className="pv-row pv-options">
      {item("enabled", enabled ? "✓ Скрытие включено" : "Скрытие выключено")}
      {item("onlyWhenFullAccess", `${checked("onlyWhenFullAccess") ? "✓ " : ""}Скрывать меню только при полном доступе`)}
      {checked("onlyWhenFullAccess") && <button type="button" className="pv-item" aria-pressed={full}
        title="Меняет только пример, не права доступа" onClick={() => setFull(!full)}>
        В примере: {full ? "полный доступ" : "по запросу"} ⇄
      </button>}
    </div>
    <div className="pv-screen" data-frame={!(clean && active("hideWindowFrame"))}>
      <div className="pv-row pv-bar">
        {item("hideWindowFrame", <><i className="pv-dots" /> Рамка macOS</>)}
        <span className="pv-grow" />
        {item("hideSidebarToggle", icon("panel"))}{item("hideNavButtons", icon("back"))}
      </div>
      <div className="pv-work">
        <div className="pv-side">
          <b>Чаты</b>
          <div className="pv-row pv-current">
            {item("hideThreadIcons", icon("spark"))}<span className="pv-grow">Поход</span>
            {item("hideThreadRowMore", icon("more"))}
          </div>
          {!(clean && active("hideChildThreads")) && <div className="pv-branch" data-preview-branch="">
            {item("hideChildThreads", <><span className="pv-chevron">{icon("down")}</span>Субагент · поиск маршрута</>)}
          </div>}
          <div className="pv-filler">Идеи</div><div className="pv-filler">Заметки</div>
          <div className="pv-row pv-bottom">{item("hideFooterMore", <>{icon("more")} Ещё</>)}</div>
        </div>
        <div className="pv-main">
          <div className="pv-row pv-title">
            <b>Поход</b>{item("hideThreadHeaderMore", icon("more"))}<span className="pv-grow" />
            {item("hideOpenIn", <>{icon("open")} Открыть</>)}{item("hideCommit", "Коммит")}
            <div className="pv-row pv-header-buttons" data-preview-header="">
              {item("hideThreadHeaderFocusBoard", <>{headerIcon("focus-board")}<svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg></>)}
              {item("hideThreadHeaderForage", <>{headerIcon("forage")}<span>1</span></>)}
              {item("hideThreadHeaderRewind", <>{headerIcon("rewind")}<span>8</span></>)}
              {item("hideThreadHeaderSessionLog", headerIcon("session-log"))}
              {item("hideThreadHeaderUltraGoal", headerIcon("ultragoal"))}
              {item("hideThreadHeaderContextCard", headerIcon("context"))}
              {item("hideRightPanelToggle", headerIcon("right"))}
            </div>
            {item("hideClosePane", icon("close"))}
          </div>
          <div className="pv-chat">
            <div className="pv-bubble">Что взять в поход?</div>
            <div className="pv-row">
              {!(clean && active("collapseToolCalls")) && item("hideThinking", "Рассуждения…")}
              {item("collapseToolCalls", "⌕ Поиск · Чтение", "› 2 вызова")}
              <span className="pv-grow" />{item("hideMessageNav", icon("nav"))}
            </div>
            <p>Начните с воды и карты маршрута.</p>
            <div className="pv-row pv-code"><code>список.txt</code><span className="pv-grow" />
              {item("hideCodeBlockActions", <>↩ {icon("copy")}</>)}
            </div>
            <div className="pv-row">{item("hideMessageActions", <>{icon("copy")}{icon("edit")}{icon("more")}</>)}</div>
          </div>
          <div className="pv-compose">
            <div className="pv-row">{item("collapseQueue", "⌄ В очереди: добавь аптечку", "› В очереди: 1")}</div>
            <div className="pv-editor">
              <div className="pv-row"><span className="pv-grow">Напишите сообщение…</span>
                {item("hidePromptCollapse", icon("down"))}</div>
              <div className="pv-row">
                <span className="pv-item" aria-hidden="true">{icon("plus")}</span>
                {item("hidePromptProviderIcon", icon("spark"))}
                {item("hideModelSelector", "Модель ⌄")}
                {item("hideLowNoneReasoning", "Выкл. · Низкое")}
                <span className="pv-grow" />
                {item("hideAdvisor", "Advisor")}{item("hideOrchestrator", "Оркестратор ⌄")}
                {item("hideMic", icon("mic"))}{item("hideSend", icon("send"))}
              </div>
            </div>
            <div className="pv-row pv-meta">
              {item("hideComposerFolder", <>{icon("folder")} Проект</>)}
              {item("hideComposerCheckout", "Локально")}{item("hideComposerBranch", <>{icon("branch")} main</>)}
              {item("hideComposerNewThread", "+ Чат")}{item("hideComposerContext", "◔ 42 %")}
              {item("hideAgentOptions", "Агент")}{item("hidePermissionMode", full ? "Полный доступ" : "По запросу")}
            </div>
          </div>
        </div>
      </div>
    </div>
    <div className="pv-help pv-caption" aria-live="polite">{clean ? "Пример без личных данных. Кнопки в чате не выполняют команды." :
      hint ? <><b>{fields[hint].label} · {checked(hint) ? "Вкл." : "Выкл."}</b> {fields[hint].description}</> :
      "Настройки сохраняются сразу. Наведите курсор или выберите элемент клавишей Tab."}</div>
  </div>;
}
