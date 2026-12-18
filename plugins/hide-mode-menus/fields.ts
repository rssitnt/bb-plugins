import { defaults } from "./state.ts";
import { AREAS } from "./rules.ts";

export const editorFields = {
    enabled: {
      type: "boolean",
      label: "Включить скрытие элементов",
      description: "Выключите, чтобы показать все элементы. Выбор ниже сохранится.",
      default: defaults.enabled,
    },
    hideAgentOptions: {
      type: "boolean",
      label: "Скрывать меню режима агента",
      description: "Убирает меню «Опции агента» из редактора сообщений. Режим агента не меняется.",
      default: defaults.hideAgentOptions,
    },
    hidePermissionMode: {
      type: "boolean",
      label: "Скрывать меню прав доступа",
      description: "Убирает меню «Режим доступа» из редактора сообщений. Права остаются прежними.",
      default: defaults.hidePermissionMode,
    },
    hideLowNoneReasoning: {
      type: "boolean",
      label: "Скрывать низкие уровни рассуждения",
      description: "Убирает варианты «Выкл.», «Нет» и «Низкое» из меню модели, не меняя выбранный уровень.",
      default: defaults.hideLowNoneReasoning,
    },
    hideAdvisor: {
      type: "boolean",
      label: "Скрывать кнопку Advisor",
      description: "Убирает переключатель Advisor из редактора чата. Проверка и её уведомления не меняются.",
      default: defaults.hideAdvisor,
    },
    hideOrchestrator: {
      type: "boolean",
      label: "Скрывать кнопку оркестратора со стрелкой",
      description: "Убирает кнопку и стрелку в новых и существующих чатах. Режим оркестратора не меняется.",
      default: defaults.hideOrchestrator,
    },
    onlyWhenFullAccess: {
      type: "boolean",
      label: "Скрывать оба меню только при полном доступе",
      description: "Условие касается только меню режима агента и прав доступа. На остальные элементы оно не влияет.",
      default: defaults.onlyWhenFullAccess,
    },
} as const;

type Field = { type: "boolean"; label: string; description: string; default: boolean };
export const fields: Record<string, Field> = { ...editorFields };
for (const area of AREAS) {
  for (const { key, label, description, default: defaultValue } of area.rules) {
    fields[key] = { type: "boolean", label, description, default: defaultValue ?? false };
  }
}

export const groups = [
  { title: "Общие настройки", keys: ["enabled"] },
  { title: "Меню и режимы редактора", keys: Object.keys(editorFields).filter(key => key !== "enabled") },
  ...AREAS.map(({ title, rules }) => ({ title, keys: rules.map(rule => rule.key) })),
];
