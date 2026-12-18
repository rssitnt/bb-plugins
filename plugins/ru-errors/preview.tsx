import { useEffect, useState, type KeyboardEvent } from "react";
import { joinDetails, translateError, type ErrorCategory, type MessageOptions } from "./rules.ts";

export type PreviewSample = {
  category: ErrorCategory;
  label: string;
  title: string;
  detail: string;
};

export const PREVIEW_SAMPLES: readonly PreviewSample[] = [
  {
    category: "quota",
    label: "Лимит (429)",
    title: "Provider rate limit reached",
    detail: "429 too many requests: rate limit exceeded (Bearer sk-live-example-secret)",
  },
  {
    category: "fallbacks",
    label: "Резервные модели",
    title: "All model fallbacks exhausted",
    detail: "Model fallbacks exhausted: 429 too many requests; Bearer sk-live-example-secret",
  },
  {
    category: "overload",
    label: "Перегрузка (503)",
    title: "503 Service Unavailable",
    detail: "The service is temporarily unavailable because it is overloaded; try again later",
  },
  {
    category: "gateway",
    label: "Сбой сети (502)",
    title: "Bad Gateway (502)",
    detail: "502 Bad Gateway: fetch failed from configured subscription gateway",
  },
  {
    category: "region",
    label: "Регион",
    title: "The model is not available in your current location",
    detail: "Request blocked by available-regions: unsupported_country_region_territory",
  },
  {
    category: "context",
    label: "Контекст (413)",
    title: "Context length exceeded",
    detail: "413 Request payload size exceeds limit; context_length_exceeded: maximum context length",
  },
  {
    category: "model",
    label: "Модель (404)",
    title: "404 Requested entity was not found",
    detail: "model_not_found: Managed BB relay is unavailable",
  },
  {
    category: "auth",
    label: "Доступ (401)",
    title: "401 Unauthorized",
    detail: "invalid_api_key: authentication failed; SUBSCRIPTION_REQUIRED",
  },
  {
    category: "safety",
    label: "Безопасность",
    title: "Prompt blocked by safety",
    detail: "PROHIBITED_CONTENT: content_filter and RECITATION",
  },
  {
    category: "bad_request",
    label: "Запрос (400)",
    title: "400 Invalid request",
    detail: "invalid_request: unsupported_reasoning_effort",
  },
  {
    category: "provider",
    label: "Сервер (500)",
    title: "500 Internal Server Error",
    detail: "Provider request failed: Request failed due to internal server error",
  },
] as const;

export function resolvePreviewSample(sample: PreviewSample, options?: MessageOptions) {
  const match = translateError(`${sample.title}\n${sample.detail}`, options);
  return {
    match,
    raw: joinDetails([sample.title, sample.detail]),
  };
}

export type PreviewProps = {
  checked: (key: string) => boolean;
  adminContact: string;
};

export function Preview({ checked, adminContact }: PreviewProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const enabled = checked("enabled");
  const showDetails = checked("showDetailsButton");
  const active = PREVIEW_SAMPLES[activeIndex] ?? PREVIEW_SAMPLES[0];
  const options: MessageOptions = { adminContact };
  const { match, raw } = resolvePreviewSample(active, options);
  const previewText = enabled ? match?.message ?? active.title : active.title;
  const previewDetails = enabled && showDetails ? raw : "";
  const tabsId = "bb-ru-errors-preview";

  useEffect(() => {
    if (!enabled) setOpen(false);
  }, [enabled]);

  function select(index: number) {
    if (index === activeIndex) return;
    setActiveIndex(index);
    setOpen(false);
  }

  function onTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    let next = index;
    if (event.key === "ArrowRight") next = (index + 1) % PREVIEW_SAMPLES.length;
    else if (event.key === "ArrowLeft") next = (index - 1 + PREVIEW_SAMPLES.length) % PREVIEW_SAMPLES.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = PREVIEW_SAMPLES.length - 1;
    select(next);
    const container = event.currentTarget.parentElement;
    container?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
  }

  return (
    <div className="bb-ru-errors-preview" data-ru-errors-preview="">
      <div className="bb-ru-errors-preview-head">
        <strong>Предпросмотр</strong>
        <span className="bb-ru-errors-preview-state">
          {enabled ? "Перевод включён" : "Перевод выключен"}
          {" · "}
          <span data-ru-errors-categories="">11 типов ошибок</span>
        </span>
      </div>
      <p className="bb-ru-errors-preview-help">
        Выберите тип ошибки, чтобы увидеть текст, который появится в чате. Настройки применяются сразу.
      </p>
      <div className="bb-ru-errors-tabs" role="tablist" aria-label="Типы ошибок" id={tabsId}>
        {PREVIEW_SAMPLES.map((sample, index) => (
          <button
            key={sample.category}
            type="button"
            role="tab"
            id={`${tabsId}-tab-${sample.category}`}
            className="bb-ru-errors-tab"
            aria-selected={index === activeIndex}
            aria-controls={`${tabsId}-panel`}
            data-ru-errors-category={sample.category}
            tabIndex={index === activeIndex ? 0 : -1}
            onClick={() => select(index)}
            onKeyDown={(event) => onTabKeyDown(event, index)}
          >
            {sample.label}
          </button>
        ))}
      </div>
      <div
        className="bb-ru-errors-preview-grid"
        role="tabpanel"
        id={`${tabsId}-panel`}
        aria-labelledby={`${tabsId}-tab-${active.category}`}
        data-active-category={active.category}
      >
        <section className="bb-ru-errors-preview-card">
          <h3>До</h3>
          <p className="bb-ru-errors-preview-original">{active.title}</p>
          <pre className="bb-ru-errors-preview-raw">{active.detail}</pre>
        </section>
        <section className="bb-ru-errors-preview-card">
          <h3>После</h3>
          <div className="bb-ru-errors-preview-error" data-enabled={enabled}>
            <p className="bb-ru-errors-preview-message" data-ru-errors-preview-message="">{previewText}</p>
            {previewDetails && (
              <div className="bb-ru-errors-preview-actions">
                <button
                  type="button"
                  className="bb-ru-errors-preview-toggle"
                  aria-expanded={open}
                  onClick={() => setOpen((value) => !value)}
                >
                  {open ? "Скрыть подробности" : "Подробности"}
                </button>
                {open && <pre className="bb-ru-errors-preview-details">{previewDetails}</pre>}
              </div>
            )}
            {!showDetails && enabled && (
              <p className="bb-ru-errors-preview-note">Кнопка «Подробности» выключена — технический текст скрыт.</p>
            )}
          </div>
          {!enabled && (
            <p className="bb-ru-errors-preview-note">Оригинальный текст остаётся без изменений.</p>
          )}
        </section>
      </div>
    </div>
  );
}
