import type { PluginClientContext } from "@getpaseo/plugin/client";
import { PrPills } from "./client/pr-pills";

export default function contribute(client: PluginClientContext) {
  return client.addComposerPillItem({
    id: "prs",
    title: "Pull requests",
    Component: PrPills,
  });
}
