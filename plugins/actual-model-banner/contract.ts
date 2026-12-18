import { z } from "zod";
import { defineRpcContract } from "@get-bb/plugin-sdk";

export const actualModelResultSchema = z.strictObject({
  active: z.boolean(),
  providerThreadId: z.string().nullable(),
  selectedModel: z.string().nullable(),
  actualProvider: z.string().nullable(),
  actualModel: z.string().nullable(),
  actualModelKey: z.string().nullable(),
  entryId: z.number().int().nullable(),
  timestamp: z.number().int().nullable(),
});

export type ActualModelResult = z.infer<typeof actualModelResultSchema>;

export const rpcContract = defineRpcContract({
  "actualModel.get": {
    input: z.strictObject({
      threadId: z.string().min(1).max(200),
      selectedModel: z.string().min(1).max(300).optional(),
    }),
    output: actualModelResultSchema,
  },
});
