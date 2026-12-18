import { defaults } from "./state.ts";

export type ErrorCategory =
  | "fallbacks"
  | "quota"
  | "overload"
  | "gateway"
  | "region"
  | "context"
  | "model"
  | "auth"
  | "safety"
  | "bad_request"
  | "provider";

export type MessageOptions = {
  adminContact?: string;
};

export type ErrorMatch = {
  category: ErrorCategory;
  code: string | null;
  message: string;
  original: string;
};

type Context = {
  adminContact: string;
};

type Rule = {
  category: ErrorCategory;
  pattern: RegExp;
  message: (context: Context) => string;
};

function normalizeOptions(options?: MessageOptions): { adminContact: string } {
  return {
    adminContact: typeof options?.adminContact === "string"
      ? options.adminContact.trim()
      : defaults.adminContact,
  };
}

export function adminHint(adminContact: string): string {
  const contact = adminContact.trim();
  return contact ? `напишите администратору (${contact})` : "напишите администратору";
}

function capitalizeHint(hint: string): string {
  return hint.charAt(0).toUpperCase() + hint.slice(1);
}

const rules: readonly Rule[] = [
  {
    category: "fallbacks",
    pattern: /all\s+model\s+fallbacks\s+exhausted|model\s+fallbacks\s+exhausted/i,
    message: (context) => `Ни одна из моделей сейчас не отвечает. Подождите пару минут или ${adminHint(context.adminContact)}.`,
  },
  {
    category: "quota",
    pattern: /\b429\b|rate[\s_-]*limit|too\s+many\s+requests|usage_limit_reached|insufficient_quota|RESOURCE_EXHAUSTED|over\s+quota|hit\s+your\s+usage\s+limit|antigravity\s+account(?:\(s\)|s)?\s+are\s+rate-limited|monthly\s+google\s+ai\s+ultra\s+allowance\s+reached|лимит\s+подписки\s+codex\s+исчерпан/i,
    message: (context) => `Достигнут лимит запросов. Подождите пару минут и отправьте сообщение ещё раз; если ошибка не проходит — ${adminHint(context.adminContact)}.`,
  },
  {
    category: "overload",
    pattern: /\b503\b|\b529\b|overloaded|capacity|temporarily\s+unavailable|service\s+unavailable/i,
    message: (context) => `Сервис сейчас перегружен. Повторите отправку через минуту; если не поможет — ${adminHint(context.adminContact)}.`,
  },
  {
    category: "gateway",
    pattern: /\b502\b|\b504\b|bad\s+gateway|gateway\s+timeout|ECONNRESET|ECONNREFUSED|ETIMEDOUT|fetch\s+failed|network\s+error|socket\s+hang\s+up|configured\s+subscription\s+gateway|empty_upstream_answer|timeout|timed\s+out/i,
    message: (context) => `Не удалось дождаться ответа. Отправьте сообщение ещё раз; если ошибка повторится — ${adminHint(context.adminContact)}.`,
  },
  {
    category: "region",
    pattern: /not\s+available\s+in\s+your\s+current\s+location|available-regions|unsupported_country_region_territory|region\s+unavailable/i,
    message: (context) => `Эта модель недоступна в текущем регионе. Если ошибка повторяется — ${adminHint(context.adminContact)}.`,
  },
  {
    category: "context",
    pattern: /context_length_exceeded|context\s+window|context\s+overflow|maximum\s+context\s+length|prompt\s+is\s+too\s+long|input\s+token\s+count\s+exceeds|request\s+payload\s+size\s+exceeds|\b413\b/i,
    message: () => "Чат стал слишком длинным. Начните новый чат или сократите сообщение.",
  },
  {
    category: "model",
    pattern: /\b404\b|requested\s+entity\s+was\s+not\s+found|NOT_FOUND|model_not_found|model\s+is\s+unavailable|managed\s+bb\s+relay\s+is\s+unavailable/i,
    message: (context) => `Выбранная модель сейчас недоступна. Повторите позже или ${adminHint(context.adminContact)}.`,
  },
  {
    category: "auth",
    pattern: /\b401\b|\b403\b|unauthorized|invalid_api_key|token\s+refresh\s+failed|authentication\s+failed|SUBSCRIPTION_REQUIRED|valid\s+license/i,
    message: (context) => `Пропал доступ к сервису моделей. ${capitalizeHint(adminHint(context.adminContact))}.`,
  },
  {
    category: "safety",
    pattern: /content_filter|content\s+filter|PROHIBITED_CONTENT|RECITATION|blocked\s+by\s+safety/i,
    message: () => "Модель отклонила запрос из-за встроенных ограничений. Попробуйте переформулировать сообщение.",
  },
  {
    category: "bad_request",
    pattern: /\b400\b|invalid_request|bad_request|unsupported_reasoning_effort/i,
    message: (context) => `Не удалось выполнить запрос с текущими настройками. Повторите попытку или ${adminHint(context.adminContact)}.`,
  },
  {
    category: "provider",
    pattern: /\b500\b|internal\s+server\s+error|provider\s+request\s+failed|request\s+failed/i,
    message: (context) => `Произошёл временный сбой на стороне сервиса. Отправьте сообщение ещё раз; если не поможет — ${adminHint(context.adminContact)}.`,
  },
];

export function extractHttpCode(text: string): string | null {
  const match = /\b(?:HTTP\s*)?([45]\d{2})\b/i.exec(text);
  return match?.[1] ?? null;
}

export function isPlainRussian(text: string): boolean {
  const value = text.trim();
  if (!value) return false;
  const cyrillic = (value.match(/[\u0400-\u04FF]/g) ?? []).length;
  const latin = (value.match(/[A-Za-z]/g) ?? []).length;
  return cyrillic >= 4 && cyrillic >= latin * 1.5;
}

/** Finds an explicit rule match, including category catch-all patterns, but not the generic provider fallback. */
export function classifyExplicitError(text: string, options?: MessageOptions): ErrorMatch | null {
  const value = text.trim();
  if (!value) return null;
  const context: Context = normalizeOptions(options);
  for (const rule of rules) {
    if (!rule.pattern.test(value)) continue;
    const code = extractHttpCode(value);
    return { category: rule.category, code, message: rule.message(context), original: value };
  }
  return null;
}

/** Classifies any technical/English text; unrecognized non-Russian errors fall into the generic provider class. */
export function classifyError(text: string, options?: MessageOptions): ErrorMatch | null {
  const value = text.trim();
  if (!value) return null;
  const explicit = classifyExplicitError(value, options);
  if (explicit) return explicit;
  const code = extractHttpCode(value);
  const hasLatin = /[A-Za-z]/.test(value);
  if (!hasLatin && isPlainRussian(value)) return null;
  const context = normalizeOptions(options);
  const providerRule = rules.find((rule) => rule.category === "provider")!;
  return {
    category: "provider",
    code,
    message: providerRule.message(context),
    original: value,
  };
}

/** Returns the Russian translation for a raw error text, or null when the text should stay untouched. */
export function translateError(text: string, options?: MessageOptions): ErrorMatch | null {
  const value = text.trim();
  if (!value) return null;
  const explicit = classifyExplicitError(value, options);
  if (explicit) return explicit;
  if (isPlainRussian(value)) return null;
  if (!/[A-Za-z]/.test(value)) return null;
  return classifyError(value, options);
}

export function scrubSecrets(text: string): string {
  return text
    .replace(/\bBearer\s+[^\s"'`,;)}\]]+/gi, "Bearer [скрыто]")
    .replace(/\bsk-[A-Za-z0-9_-]{4,}\b/g, "sk-[скрыто]");
}

export function joinDetails(parts: readonly (string | null | undefined)[]): string {
  const lines: string[] = [];
  for (const part of parts) {
    const cleaned = part?.trim();
    if (!cleaned) continue;
    if (!lines.includes(cleaned)) lines.push(cleaned);
  }
  return scrubSecrets(lines.join("\n"));
}
