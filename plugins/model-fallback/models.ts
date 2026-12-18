export type CatalogModel = {
  id?: unknown;
  model?: unknown;
  displayName?: unknown;
  description?: unknown;
  supportedReasoningEfforts?: unknown;
  reasoningLevels?: unknown;
  defaultReasoningEffort?: unknown;
  routeProviderId?: unknown;
};

export type CatalogLike = {
  models?: readonly CatalogModel[];
  selectedOnlyModels?: readonly CatalogModel[];
};

export type NormalizedModel = {
  id: string;
  model: string;
  displayName: string;
  reasoningLevels: string[];
  defaultReasoningLevel: string | null;
};

export type ModelSelection = {
  model: NormalizedModel;
  reasoningLevel: string | null;
  reasoningPatch: { reasoningLevel?: string };
};

export type ChainPreviewItem = {
  query: string;
  matched: boolean;
  modelId: string | null;
  displayName: string | null;
};

export function parseFallbackChain(value: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const part of value.split(/[,;\n]/)) {
    const item = part.trim();
    if (!item) continue;
    const key = item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}

function nonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function stringListFrom(value: unknown, keys: readonly string[]): string[] {
  if (!Array.isArray(value)) return [];
  const result: string[] = [];
  for (const item of value) {
    let text: string | null = null;
    if (typeof item === "string") text = item.trim();
    else if (typeof item === "object" && item !== null) {
      const record = item as Record<string, unknown>;
      for (const key of keys) {
        const candidate = nonEmptyString(record[key]);
        if (candidate) { text = candidate; break; }
      }
    }
    if (text && !result.includes(text)) result.push(text);
  }
  return result;
}

export function catalogModels(catalog: CatalogLike | readonly CatalogModel[] | null | undefined): NormalizedModel[] {
  const list: readonly CatalogModel[] = Array.isArray(catalog)
    ? catalog
    : catalog && typeof catalog === "object"
      ? [
          ...(Array.isArray((catalog as CatalogLike).models) ? (catalog as CatalogLike).models! : []),
          ...(Array.isArray((catalog as CatalogLike).selectedOnlyModels) ? (catalog as CatalogLike).selectedOnlyModels! : []),
        ]
      : [];
  const seen = new Set<string>();
  const result: NormalizedModel[] = [];
  for (const raw of list) {
    if (!raw || typeof raw !== "object") continue;
    const id = nonEmptyString(raw.id);
    if (!id) continue;
    const key = id.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    const model = nonEmptyString(raw.model) ?? id;
    const displayName = nonEmptyString(raw.displayName) ?? id;
    const fromEfforts = stringListFrom(raw.supportedReasoningEfforts, ["reasoningEffort", "id", "effort", "value"]);
    const fromLevels = stringListFrom(raw.reasoningLevels, ["id", "value", "reasoningEffort"]);
    const reasoningLevels = [...new Set([...fromLevels, ...fromEfforts])];
    const defaultReasoningLevel = nonEmptyString(raw.defaultReasoningEffort);
    result.push({ id, model, displayName, reasoningLevels, defaultReasoningLevel });
  }
  return result;
}

function suffixOf(value: string): string {
  const parts = value.split("/").filter((part) => part.length > 0);
  return parts.length > 0 ? parts[parts.length - 1]! : value;
}

export function isAbliteratedModel(model: Pick<NormalizedModel, "id" | "model" | "displayName">): boolean {
  const haystack = `${model.id} ${model.model} ${model.displayName}`;
  return /abliterated|\brefuseless\b|(?:^|[^a-z0-9])abl(?:$|[^a-z0-9])/i.test(haystack);
}

function queryExplicitlyAllowsAbl(query: string): boolean {
  return /(?:^|[^a-z0-9])abl(?:iterated)?(?:$|[^a-z0-9])|\brefuseless\b/i.test(query);
}

/**
 * Matches a fallback-chain entry against the provider catalog by strict priority:
 * 1 exact id (case-insensitive), 2 exact suffix after last '/', 3 exact displayName,
 * 4 unambiguous substring. Abliterated/refuseless/abl models are skipped unless
 * the chain entry itself names abl/abliterated or an exact id.
 */
export function matchModel(query: string, catalog: readonly NormalizedModel[]): NormalizedModel | null {
  const q = query.trim();
  if (!q) return null;
  const lower = q.toLowerCase();
  const allowAbl = queryExplicitlyAllowsAbl(q);

  const exactId = catalog.find((model) => model.id.toLowerCase() === lower);
  if (exactId) return exactId;

  const exactSuffix = catalog.find((model) => (
    (suffixOf(model.id).toLowerCase() === lower || suffixOf(model.model).toLowerCase() === lower)
    && (allowAbl || !isAbliteratedModel(model))
  ));
  if (exactSuffix) return exactSuffix;

  const exactDisplay = catalog.find((model) => model.displayName.toLowerCase() === lower);
  if (exactDisplay) {
    if (!isAbliteratedModel(exactDisplay) || allowAbl) return exactDisplay;
    return null;
  }

  const eligible = catalog.filter((model) => allowAbl || !isAbliteratedModel(model));
  const substring = eligible.filter((model) => {
    const haystack = `${model.id} ${model.model} ${model.displayName}`.toLowerCase();
    return haystack.includes(lower);
  });
  return substring.length === 1 ? substring[0]! : null;
}

export function chooseReasoningLevel(
  target: Pick<NormalizedModel, "reasoningLevels">,
  current: string | null | undefined,
): string | null {
  const levels = target.reasoningLevels;
  if (levels.length === 0) return null;
  const currentText = current?.trim() ?? "";
  if (currentText && levels.includes(currentText)) return currentText;
  if (levels.includes("medium")) return "medium";
  return levels[0] ?? null;
}

export function selectNextModel(params: {
  chain: readonly string[];
  catalog: readonly NormalizedModel[];
  currentModelId: string | null;
  currentModelName?: string | null;
  tried: readonly string[];
  currentReasoningLevel: string | null | undefined;
}): ModelSelection | null {
  const tried = new Set(params.tried.map((item) => item.toLowerCase()));
  if (params.currentModelId) tried.add(params.currentModelId.toLowerCase());
  const currentLower = params.currentModelId?.toLowerCase() ?? null;
  const currentNameLower = params.currentModelName?.toLowerCase() ?? null;

  for (const item of params.chain) {
    const matched = matchModel(item, params.catalog);
    if (!matched) continue;
    if (tried.has(matched.id.toLowerCase())) continue;
    if (currentLower && matched.id.toLowerCase() === currentLower) continue;
    if (!currentLower && currentNameLower && matched.id.toLowerCase() === currentNameLower) continue;
    const reasoningLevel = chooseReasoningLevel(matched, params.currentReasoningLevel ?? null);
    return {
      model: matched,
      reasoningLevel,
      reasoningPatch: reasoningLevel ? { reasoningLevel } : {},
    };
  }
  return null;
}

export function previewChain(chain: readonly string[], catalog: readonly NormalizedModel[]): ChainPreviewItem[] {
  return chain.map((query) => {
    const matched = matchModel(query, catalog);
    return {
      query,
      matched: Boolean(matched),
      modelId: matched ? matched.id : null,
      displayName: matched ? matched.displayName : null,
    };
  });
}
