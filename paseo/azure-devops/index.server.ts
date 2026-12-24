import type { PluginServerContext } from "@getpaseo/plugin/server";
import { createHandlers } from "./server/handlers";
import * as rpc from "./shared/rpc";
import { adoSettings } from "./shared/settings";

export default function contribute(server: PluginServerContext) {
  const h = createHandlers(server.registerSettings(adoSettings));
  server.handle(rpc.resolveRpc, h.resolve);
  server.handle(rpc.prListRpc, h.prList);
  server.handle(rpc.prDetailRpc, h.prDetail);
  server.handle(rpc.prActionRpc, h.prAction);
  server.handle(rpc.buildActionRpc, h.buildAction);
  server.handle(rpc.wiListRpc, h.wiList);
  server.handle(rpc.wiDetailRpc, h.wiDetail);
  server.handle(rpc.wiMetaRpc, h.wiMeta);
  server.handle(rpc.wiCreateRpc, h.wiCreate);
  server.handle(rpc.wiUpdateRpc, h.wiUpdate);
  server.handle(rpc.wiDeleteRpc, h.wiDelete);
  server.handle(rpc.wiCommentRpc, h.wiComment);
  return () => {};
}
