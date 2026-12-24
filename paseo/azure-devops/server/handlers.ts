import type { RpcInput } from "@getpaseo/plugin";
import type { PluginSettings } from "@getpaseo/plugin/server";
import type { AdoTarget } from "../shared/remote";
import type * as rpc from "../shared/rpc";
import type { adoSettings } from "../shared/settings";
import * as ado from "./ado";
import { type AdoRequest, createRequest } from "./http";
import { requireTarget, resolveTarget } from "./resolve";

type Settings = PluginSettings<typeof adoSettings.schema>;

const ME_TTL_MS = 60 * 60_000;

export function createHandlers(settings: Settings, makeRequest: (organization: string) => AdoRequest = createRequest) {
  const requests = new Map<string, AdoRequest>();
  const me = new Map<string, { at: number; value: Promise<ado.Me> }>();

  function requestFor(organization: string): AdoRequest {
    let request = requests.get(organization);
    if (!request) {
      request = makeRequest(organization);
      requests.set(organization, request);
    }
    return request;
  }

  function meFor(organization: string): Promise<ado.Me> {
    const cached = me.get(organization);
    if (cached && Date.now() - cached.at < ME_TTL_MS) return cached.value;
    const value = ado.getMe(requestFor(organization));
    // Don't cache a failure (expired credential, network)
    value.catch(() => me.delete(organization));
    me.set(organization, { at: Date.now(), value });
    return value;
  }

  async function scope(rootPath: string): Promise<{ target: AdoTarget; request: AdoRequest }> {
    const target = await requireTarget(settings, rootPath);
    return { target, request: requestFor(target.organization) };
  }

  return {
    resolve: ({ rootPath }: RpcInput<typeof rpc.resolveRpc>) => resolveTarget(settings, rootPath),

    async prList({ rootPath, filter }: RpcInput<typeof rpc.prListRpc>) {
      const { target, request } = await scope(rootPath);
      const user = await meFor(target.organization);
      const prs = await ado.listPullRequests(request, target, filter, user);
      return { prs, me: { id: user.id, name: user.name } };
    },

    async prDetail({ rootPath, id }: RpcInput<typeof rpc.prDetailRpc>) {
      const { target, request } = await scope(rootPath);
      return ado.pullRequestDetail(request, target, id, await meFor(target.organization));
    },

    async prAction({ rootPath, ...input }: RpcInput<typeof rpc.prActionRpc>) {
      const { target, request } = await scope(rootPath);
      return ado.pullRequestAction(request, target, input, await meFor(target.organization));
    },

    async buildAction({ rootPath, buildId, action }: RpcInput<typeof rpc.buildActionRpc>) {
      const { target, request } = await scope(rootPath);
      return ado.buildAction(request, target, buildId, action);
    },

    async wiList({ rootPath, ...input }: RpcInput<typeof rpc.wiListRpc>) {
      const { target, request } = await scope(rootPath);
      return ado.listWorkItems(request, target, input);
    },

    async wiDetail({ rootPath, id }: RpcInput<typeof rpc.wiDetailRpc>) {
      const { target, request } = await scope(rootPath);
      return { item: await ado.workItemDetail(request, target, id) };
    },

    async wiMeta({ rootPath }: RpcInput<typeof rpc.wiMetaRpc>) {
      const { target, request } = await scope(rootPath);
      const [types, user] = await Promise.all([ado.workItemMeta(request, target), meFor(target.organization)]);
      return { types, me: user };
    },

    async wiCreate({ rootPath, ...input }: RpcInput<typeof rpc.wiCreateRpc>) {
      const { target, request } = await scope(rootPath);
      return { item: await ado.createWorkItem(request, target, input) };
    },

    async wiUpdate({ rootPath, id, ...fields }: RpcInput<typeof rpc.wiUpdateRpc>) {
      const { target, request } = await scope(rootPath);
      return { item: await ado.updateWorkItem(request, target, id, fields) };
    },

    async wiDelete({ rootPath, id }: RpcInput<typeof rpc.wiDeleteRpc>) {
      const { target, request } = await scope(rootPath);
      return ado.deleteWorkItem(request, target, id);
    },

    async wiComment({ rootPath, id, text }: RpcInput<typeof rpc.wiCommentRpc>) {
      const { target, request } = await scope(rootPath);
      return ado.commentWorkItem(request, target, id, text);
    },
  };
}
