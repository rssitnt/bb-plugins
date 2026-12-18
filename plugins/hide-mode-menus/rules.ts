// Adapted from n30g30/bb-plugin-minus 0.2.1 (MIT), see LICENSE-Minus.
import { localized } from "./labels.ts";

// Each rule becomes one boolean setting, grouped by the area of bb it belongs to.
// When on, its selectors get display:none and its css is added (collapseToolCalls and collapseQueue have neither: see group-tools.ts, collapse-queue.ts).
// Selectors target bb's own aria labels and data attributes, verified against bb 0.47.
type Rule = {
  key: string;
  label: string;
  description: string;
  selectors: readonly string[];
  css?: string;
  default?: boolean;
};

// BB 0.52 uses folder; older clients use workspace. Match either half of the split button.
const OPEN_IN = [
  'button[aria-label^="Open folder in"]', 'button[aria-label="Choose another app to open folder"]',
  'button[aria-label^="Open workspace in"]', 'button[aria-label="Choose another app to open workspace"]',
].join(",");

export const AREAS: readonly { title: string; rules: readonly Rule[] }[] = [
  {
    title: "Окно",
    rules: [
      {
        // macOS desktop frames the workbench as a card: an 8px lip on the sides and bottom,
        // rounded corners from --bb-frame-card-radius and an SVG mask with a fixed 8px radius.
        key: "hideWindowFrame",
        label: "Убрать рамку окна в macOS",
        description: "Убирает отступы и скругления рабочей области в приложении для Mac.",
        selectors: [],
        css: ":root{--bb-frame-window-lip:0px!important;--bb-frame-card-radius:0px!important;--bb-window-card-mask:none!important;--bb-window-card-mask-square-left:none!important}[data-framed]{--bb-window-frame-lip:0px!important;--bb-window-frame-leading-lip:0px!important}",
      },
    ],
  },
  {
    title: "Боковая панель",
    rules: [
      {
        key: "hideNavButtons",
        label: "Скрывать кнопки «Назад» и «Вперёд»",
        description: "Кнопки навигации внутри браузера останутся на месте.",
        // The Browser panel has its own unshortcut "Go back"; keep it.
        selectors: [
          'button[aria-label="Go back"][aria-keyshortcuts]',
          'button[aria-label="Go forward"][aria-keyshortcuts]',
        ],
      },
      {
        key: "hideSidebarToggle",
        label: "Скрывать кнопку боковой панели",
        description: "Переключать панель по-прежнему можно с клавиатуры.",
        selectors: ['button[data-sidebar="trigger"]'],
      },
      {
        key: "hideThreadIcons",
        label: "Скрывать значки провайдеров",
        description: "Убирает значки рядом с названиями чатов.",
        selectors: ["[data-sidebar-thread-provider]"],
      },
      {
        key: "hideThreadRowMore",
        label: "Скрывать многоточие в списке чатов",
        description: "Меню чата останется доступно по правой кнопке мыши.",
        selectors: ["[data-thread-actions-trigger]"],
      },
      {
        key: "hideFooterMore",
        label: "Скрывать кнопку «Ещё» внизу панели",
        description: "Убирает дополнительные действия в нижней части боковой панели.",
        selectors: ['button[aria-label="More footer actions"]'],
      },
      {
        // BB 0.52 thread-list: a parent thread row is the first child of its sticky group and
        // holds a[data-sidebar-thread-id] plus button[aria-expanded][data-sidebar-rename-anchor];
        // the second child holds the hairline and nested child threads (including subagents).
        // Environment groups also use sticky groups, but their first child has no thread link.
        // Environment-grouped parent threads render nested sticky groups inside the environment
        // group's child container, so the same selectors reach them too.
        key: "hideChildThreads",
        label: "Скрывать вложенные чаты субагентов",
        description: "Полностью скрывает дочерние ветки субагентов и стрелку их раскрытия в списке чатов. Сами субагенты продолжают работать.",
        selectors: [
          '[data-sidebar-sticky-group]:has(> :first-child a[data-sidebar-thread-id]) > :nth-child(2)',
          '[data-sidebar-sticky-group]:has(> :first-child a[data-sidebar-thread-id]) > :first-child button[aria-expanded][data-sidebar-rename-anchor]',
        ],
        default: true,
      },
    ],
  },
  {
    title: "Заголовок чата",
    rules: [
      {
        key: "hideThreadHeaderMore",
        label: "Скрывать многоточие у заголовка",
        description: "Убирает меню действий рядом с названием открытого чата.",
        selectors: ['button[aria-label="Thread actions"]:not([data-thread-actions-trigger])'],
      },
      {
        key: "hideCommit",
        label: "Скрывать кнопку коммита",
        description: "Убирает действие Git в заголовке чата.",
        // No label (its text changes with git state), so match its slot instead.
        selectors: [
          `[data-thread-header-workflow-actions] > [data-thread-header-responsive-action]:not(:has(${OPEN_IN}))`,
        ],
      },
      {
        key: "hideOpenIn",
        label: "Скрывать меню «Открыть в…»",
        description: "Убирает выбор внешнего приложения для рабочей области.",
        selectors: [`[data-thread-header-responsive-action]:has(${OPEN_IN})`],
      },
      {
        key: "hideClosePane",
        label: "Скрывать крестик закрытия",
        description: "Убирает кнопку закрытия области чата.",
        selectors: ['[data-thread-header-pane-actions] button[aria-label="Close pane"]'],
      },
      {
        key: "hideRightPanelToggle",
        label: "Скрывать кнопку правой панели",
        description: "Не изменяет состояние самой панели.",
        selectors: [
          'button[aria-label^="Show right panel"]:not([role=switch])',
          'button[aria-label^="Hide right panel"]:not([role=switch])',
        ],
      },
      {
        // Stable plugin-slot boundaries inside bb's thread header. Direct children of
        // the workflow-actions row exclude portaled overlays and neighbor controls.
        key: "hideThreadHeaderFocusBoard",
        label: "Скрывать кнопку Focus Board",
        description: "Убирает кнопку доски Focus Board в заголовке чата. Сама доска и её данные не меняются.",
        selectors: [
          '[data-thread-header-workflow-actions] > [data-bb-plugin-root][data-bb-plugin="focus-board"]',
        ],
        default: false,
      },
      {
        key: "hideThreadHeaderForage",
        label: "Скрывать кнопку Forage Research",
        description: "Убирает кнопку исследования Forage в заголовке чата. Поиск и материалы треда остаются доступны.",
        selectors: [
          '[data-thread-header-workflow-actions] > [data-bb-plugin-root][data-bb-plugin="forage"]',
        ],
        default: true,
      },
      {
        key: "hideThreadHeaderRewind",
        label: "Скрывать кнопку Rewind",
        description: "Убирает кнопку отката Rewind в заголовке чата. Контрольные точки и история не удаляются.",
        selectors: [
          '[data-thread-header-workflow-actions] > [data-bb-plugin-root][data-bb-plugin="rewind"]',
        ],
        default: false,
      },
      {
        key: "hideThreadHeaderSessionLog",
        label: "Скрывать кнопку Session Log",
        description: "Убирает кнопку журнала сессии Session Log в заголовке чата, если плагин установлен.",
        selectors: [
          '[data-thread-header-workflow-actions] > [data-bb-plugin-root][data-bb-plugin="session-log"]',
        ],
        default: true,
      },
      {
        key: "hideThreadHeaderUltraGoal",
        label: "Скрывать значок провайдера UltraGoal",
        description: "Убирает значок провайдера UltraGoal в заголовке чата. Провайдер и цели не меняются.",
        selectors: [
          '[data-thread-header-workflow-actions] > [data-bb-plugin-root][data-bb-plugin="ultragoal"]',
        ],
        default: true,
      },
      {
        // Native context-card control: pinned and unpinned states share the LayoutList glyph.
        key: "hideThreadHeaderContextCard",
        label: "Скрывать кнопку контекста треда",
        description: "Убирает кнопку закрепления и настроек контекста в заголовке чата. Контекст не меняется.",
        selectors: ['[data-thread-header-pane-actions] button:has([data-icon="LayoutList"])'],
        default: true,
      },
    ],
  },
  {
    title: "Переписка",
    rules: [
      {
        key: "hideThinking",
        label: "Скрывать ход рассуждений",
        description: "Убирает строки размышлений из переписки, не меняя работу модели.",
        selectors: ['[data-timeline-row-id*=":kind:reasoning"]'],
      },
      {
        key: "collapseToolCalls",
        label: "Группировать вызовы инструментов",
        description: "Объединяет последовательные вызовы и рассуждения в раскрываемую строку со счётчиком.",
        selectors: [],
      },
      {
        // The row under each message that holds copy, edit, side chat and "..." (fades in on hover).
        key: "hideMessageActions",
        label: "Скрывать действия под сообщениями",
        description: "При наведении не появятся кнопки копирования, редактирования и других действий.",
        // visibility, not display: the row keeps its height so message spacing stays the same.
        selectors: [],
        css: '[data-timeline-row-id] div:has(> div > button[aria-label="Message actions"]),[data-timeline-row-id] div:has(> div > button[aria-label="Message actions"]) *{visibility:hidden!important}',
      },
      {
        // Wrap and copy sit in one group in the code block header; the language label stays.
        key: "hideCodeBlockActions",
        label: "Скрывать действия над кодом",
        description: "Убирает перенос строк и копирование, оставляя название языка.",
        // With no language label the header is empty, so drop it and pad the code like its bottom edge.
        // With a label, drop only the buttons and keep the label row.
        selectors: [
          '[data-clipboard-ignore]:has(> span:empty):has(button[aria-label="Wrap lines"])',
          '[data-clipboard-ignore] > div:has(button[aria-label="Wrap lines"])',
        ],
        css: '[data-clipboard-ignore]:has(> span:empty):has(button[aria-label="Wrap lines"]) + pre{padding-top:.75rem!important}',
      },
      {
        key: "hideMessageNav",
        label: "Скрывать навигатор сообщений",
        description: "Убирает полосу перехода между сообщениями справа.",
        selectors: ["[data-thread-toc]"],
      },
    ],
  },
  {
    title: "Поле ввода",
    rules: [
      {
        key: "collapseQueue",
        label: "Сворачивать очередь сообщений",
        description: "Новая очередь открывается свёрнутой. Её можно развернуть вручную.",
        selectors: [],
      },
      {
        key: "hidePromptCollapse",
        label: "Скрывать стрелку сворачивания",
        description: "Убирает кнопку сворачивания поля ввода.",
        selectors: ['button[aria-label="Collapse prompt box"]'],
      },
      {
        key: "hidePromptPlus",
        label: "Скрывать кнопку «+»",
        description: "Убирает меню дополнительных действий в поле ввода.",
        selectors: ['[data-promptbox-action-row] button[aria-label="Prompt actions"]'],
      },
      {
        key: "hideModelSelector",
        label: "Скрывать выбор модели",
        description: "Убирает меню провайдера и модели, не меняя выбор.",
        selectors: ['[data-promptbox-action-row] button[aria-label^="Provider, model"]'],
      },
      {
        key: "hidePromptProviderIcon",
        label: "Скрывать значок провайдера в редакторе",
        description: "Оставляет название модели без значка.",
        selectors: [
          '[data-promptbox-action-row] button[aria-label^="Provider, model"] [aria-hidden="true"]:has(> [data-provider-logo])',
        ],
      },
      {
        key: "hideMic",
        label: "Скрывать кнопку голосового ввода",
        description: "Убирает микрофон и действия голосового ввода.",
        selectors: ['[data-promptbox-action-row] button[aria-label$="voice input"]'],
      },
      {
        // Send, send options, and stop share this group.
        key: "hideSend",
        label: "Скрывать отправку и остановку",
        description: "Убирает кнопки отправки, её параметров и остановки. Enter по-прежнему отправляет сообщение.",
        selectors: ["[data-promptbox-submit-group]"],
      },
    ],
  },
  {
    title: "Под полем ответа",
    rules: [
      {
        key: "hideComposerFolder",
        label: "Скрывать папку проекта",
        description: "Убирает название папки под полем ответа.",
        selectors: ['[data-follow-up-composer-footer] [data-option-display][title^="Project:"]'],
      },
      {
        key: "hideComposerCheckout",
        label: "Скрывать рабочее окружение",
        description: "Убирает сведения о рабочей копии проекта.",
        selectors: ['[data-follow-up-composer-footer] div:has(> [data-option-display][title^="Environment:"])'],
      },
      {
        key: "hideComposerBranch",
        label: "Скрывать ветку",
        description: "Убирает название ветки Git под полем ответа.",
        selectors: [
          "[data-follow-up-composer-footer] button[data-promptbox-hide-branch-compact]",
          "[data-follow-up-composer-footer] span[data-promptbox-hide-branch-compact]",
        ],
      },
      {
        key: "hideComposerNewThread",
        label: "Скрывать кнопку нового чата",
        description: "Убирает кнопку создания чата в том же окружении.",
        selectors: ['button[aria-label="New thread in this environment"]'],
      },
      {
        key: "hideComposerContext",
        label: "Скрывать заполнение контекста",
        description: "Убирает индикатор использованной части контекстного окна.",
        selectors: ['[data-follow-up-composer-footer] button[aria-label^="Context window"]'],
      },
    ],
  },
];

// bb's flat declarative settings form, replaced on this plugin's page by the grouped section.
const FLAT_FORM = (pluginId: string) =>
  [
    `[data-resource-detail-section="configuration"]:has(> [data-testid="plugin-detail-${pluginId}"] [data-hmm-settings]) > :not([data-testid])`,
    `[data-testid="plugin-detail-${pluginId}"]:has([data-hmm-settings]) > :not([data-testid="plugin-settings-sections"])`,
  ].join(",");

export function buildCss(pluginId: string, enabled: (key: string) => boolean): string {
  const rules = AREAS.flatMap((area) => area.rules).filter((rule) => enabled(rule.key));
  return [
    ...[FLAT_FORM(pluginId), ...rules.filter((r) => r.selectors.length > 0).map((r) => r.selectors.join(","))].map(
      (selectors) => `${selectors}{display:none!important}`,
    ),
    ...rules.flatMap((r) => (r.css === undefined ? [] : [r.css])),
  ].map(localized).join("\n");
}
