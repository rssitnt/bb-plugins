import type { BbPluginApi } from "@get-bb/plugin-sdk";
import { fields } from "./fields.ts";

export default function register(bb: BbPluginApi): void {
  bb.settings.define(fields);
}
