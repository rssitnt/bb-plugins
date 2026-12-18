import { z } from "zod";
import { defineRpcContract } from "@get-bb/plugin-sdk";

export const settingsSchema = z.strictObject({
  enabled: z.boolean(),
  fallbackChain: z.string(),
  maxSwitchesPerTurn: z.string(),
  switchOnMidStream: z.boolean(),
  switchOnContentFilter: z.boolean(),
});
export type SettingsResult = z.infer<typeof settingsSchema>;

export const historyEntrySchema = z.strictObject({
  at: z.number(),
  threadId: z.string(),
  fromModel: z.string(),
  toModel: z.string(),
  reason: z.string(),
  attemptNumber: z.number(),
});
export type HistoryEntryResult = z.infer<typeof historyEntrySchema>;

export const providerCatalogSchema = z.strictObject({
  providerId: z.string(),
  displayName: z.string(),
  available: z.boolean(),
  models: z.array(z.strictObject({
    id: z.string(),
    model: z.string(),
    displayName: z.string(),
    reasoningLevels: z.array(z.string()),
    defaultReasoningLevel: z.string().nullable(),
  })),
  error: z.string().nullable(),
});
export type ProviderCatalogResult = z.infer<typeof providerCatalogSchema>;

export const statusResultSchema = z.strictObject({
  settings: settingsSchema,
  chain: z.array(z.string()),
  providers: z.array(providerCatalogSchema),
  history: z.array(historyEntrySchema),
});
export type StatusResult = z.infer<typeof statusResultSchema>;

export const historyClearResultSchema = z.strictObject({
  ok: z.literal(true),
});
export type HistoryClearResult = z.infer<typeof historyClearResultSchema>;

export const rpcContract = defineRpcContract({
  "status.get": {
    input: z.strictObject({}),
    output: statusResultSchema,
  },
  "history.clear": {
    input: z.strictObject({}),
    output: historyClearResultSchema,
  },
});
