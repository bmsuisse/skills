import type { PluginServerContext } from "@getpaseo/plugin/server";
import { prs } from "./server/prs";
import { prsRpc } from "./shared/rpc";

export default function contribute(server: PluginServerContext) {
  server.handle(prsRpc, prs);
  return () => {};
}
