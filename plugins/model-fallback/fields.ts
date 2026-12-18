export const FALLBACK_MODELS = "DeepSeek, Hydrogen, Astra";
export const MAX_SWITCH_VALUES = ["1", "2", "3", "4"] as const;
export type MaxSwitchValue = (typeof MAX_SWITCH_VALUES)[number];

export type Field =
  | { type: "boolean"; label: string; description: string; default: boolean }
  | { type: "string"; label: string; description: string; default: string }
  | { type: "select"; label: string; description: string; options: string[]; default: string };

export const fields: Record<string, Field> = {
  enabled: {
    type: "boolean",
    label: "Автоматически переключать модель при ошибке",
    description: "При сбое запроса выбирает следующую доступную модель из списка и повторяет отправку.",
    default: true,
  },
  fallbackChain: {
    type: "string",
    label: "Порядок запасных моделей",
    description: "Модели через запятую в порядке предпочтения. Подбирает следующую доступную модель текущего провайдера.",
    default: FALLBACK_MODELS,
  },
  maxSwitchesPerTurn: {
    type: "select",
    label: "Максимум переключений за один запрос",
    description: "Сколько раз подряд можно сменить модель в рамках одного запроса.",
    options: [...MAX_SWITCH_VALUES],
    default: "2",
  },
  switchOnMidStream: {
    type: "boolean",
    label: "Переключать при обрыве в процессе ответа",
    description: "Срабатывает и тогда, когда провайдер уже начал отвечать и связь оборвалась.",
    default: true,
  },
  switchOnContentFilter: {
    type: "boolean",
    label: "Переключать при срабатывании фильтра контента",
    description: "Пробует следующую модель, если запрос отклонён встроенным фильтром безопасности.",
    default: true,
  },
};
