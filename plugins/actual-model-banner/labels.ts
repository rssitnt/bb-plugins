// Pure model-name formatting and comparison helpers for the banner UI.
// Russian labels match the BB model names used by bb-harness.

export const MODEL_LABELS: Readonly<Record<string, string>> = Object.freeze({
  "openai-codex/gpt-6.3-astra": "Astra",
  "openai-codex/gpt-6.2-sol": "Sol",
  "openai-codex/gpt-6.2-astra": "Astra 6.2",
  "google-ai-ultra/gemini-4-hydrogen": "Hydrogen",
  "google-ai-ultra/gemini-4-neon": "Neon",
  "bb-opencode-go-pool/opencode-go/deepseek-v4.1-flash": "DeepSeek",
  "bb-refuseless/deepseek-v4.1-flash-abliterated": "deepseek abl",
  "bb-refuseless/kimi-k3.1-pro-abliterated": "kimi abl",
});

const MAX_FALLBACK_LENGTH = 48;

/** Readable short model name; falls back to the model part of an unknown ID. */
export function modelLabel(id: string | null | undefined): string {
  if (typeof id !== "string") return "";
  const trimmed = id.trim();
  if (!trimmed) return "";
  const known = MODEL_LABELS[trimmed];
  if (known !== undefined) return known;
  const parts = trimmed.split("/").filter((part) => part.length > 0);
  const fallback = parts.length > 0 ? parts[parts.length - 1] : trimmed;
  return fallback.length > MAX_FALLBACK_LENGTH ? fallback.slice(0, MAX_FALLBACK_LENGTH) : fallback;
}

/** Full actual model key from an assistant message (`provider/model`). */
export function modelKey(provider: string | null | undefined, model: string | null | undefined): string | null {
  if (typeof provider !== "string" || typeof model !== "string") return null;
  const p = provider.trim();
  const m = model.trim();
  if (!p || !m) return null;
  return `${p}/${m}`;
}

/** A banner is needed only when both models are known and differ. */
export function isModelMismatch(selectedModel: string | null | undefined, actualModelKey: string | null | undefined): boolean {
  if (typeof selectedModel !== "string" || typeof actualModelKey !== "string") return false;
  const selected = selectedModel.trim();
  const actual = actualModelKey.trim();
  if (!selected || !actual) return false;
  return selected !== actual;
}

/** Warning text shown above the composer. */
export function bannerText(selectedModel: string, actualModelKey: string): string {
  return `Переброс модели · выбрана ${modelLabel(selectedModel)} → отвечает ${modelLabel(actualModelKey)}`;
}

/** Dismissal applies only to the current thread and actual model pair. */
export function isDismissed(
  dismissed: { threadId: string; actualModelKey: string } | null | undefined,
  threadId: string,
  actualModelKey: string,
): boolean {
  return Boolean(dismissed && dismissed.threadId === threadId && dismissed.actualModelKey === actualModelKey);
}
