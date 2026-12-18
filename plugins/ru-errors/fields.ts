import { defaults } from "./state.ts";

export type BooleanField = {
  type: "boolean";
  label: string;
  description: string;
  default: boolean;
};

export type StringField = {
  type: "string";
  label: string;
  description: string;
  default: string;
};

export type Field = BooleanField | StringField;

export const fields: Record<string, Field> = {
  enabled: {
    type: "boolean",
    label: "Переводить системные ошибки на русский",
    description: "Переводит технические ошибки и всплывающие уведомления об ошибках в чате. Оригинальный текст доступен по кнопке «Подробности».",
    default: defaults.enabled,
  },
  showDetailsButton: {
    type: "boolean",
    label: "Показывать кнопку «Подробности»",
    description: "Добавляет к переведённой ошибке кнопку для просмотра исходного технического текста без секретов.",
    default: defaults.showDetailsButton,
  },
  adminContact: {
    type: "string",
    label: "Контакт администратора",
    description: "Необязательно. Например, имя, Telegram или почта — добавится к фразе «напишите администратору».",
    default: defaults.adminContact,
  },
};
