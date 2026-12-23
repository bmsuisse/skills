import type { PluginComposerPillItemProps } from "@getpaseo/plugin/client";
import {
  openExternalUrl,
  useAgent,
  useRpc,
  useWorkspace,
} from "@getpaseo/plugin/client";
import { ComposerPill } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { prLabel } from "../shared/prs";
import { prsRpc } from "../shared/rpc";

const REFRESH_MS = 30_000;

function prIcon(state: string, draft: boolean) {
  if (draft) return "GitPullRequestDraft";
  if (state === "merged") return "GitMerge";
  if (state === "closed" || state === "abandoned")
    return "GitPullRequestClosed";
  return "GitPullRequest";
}

// One pill per open PR of the workspace's branch, and one per issue it closes, above the agent's composer
export function PrPills({ workspaceId, agentId }: PluginComposerPillItemProps) {
  const directory = useWorkspace(workspaceId, (w) => w.directory);
  const agentStatus = useAgent(agentId, (a) => a.status);
  const readPrs = useRpc(prsRpc);

  const { data: prs, refetch } = useQuery({
    queryKey: ["bdt-status", directory],
    queryFn: async () => {
      const { prs } = await readPrs({ directory: directory ?? "" });
      // An error keeps the last answer on screen, as when bdt is missing or times out
      if (prs === null) throw new Error("bdt did not answer");
      return prs;
    },
    enabled: !!directory,
    refetchInterval: REFRESH_MS,
    retry: false,
  });

  // A finished turn is when the branch was most likely pushed or a PR opened
  useEffect(() => {
    if (agentStatus === "idle") void refetch();
  }, [agentStatus, refetch]);

  if (!prs?.length) return null;
  return (
    <>
      {prs.flatMap((pr) => [
        <ComposerPill
          key={pr.url}
          icon={prIcon(pr.state, pr.draft)}
          label={prLabel(pr)}
          title={pr.title || "PR #" + pr.number}
          onPress={() => openExternalUrl(pr.url)}
        />,
        ...pr.issues.map((issue) => (
          <ComposerPill
            key={pr.url + issue.url}
            icon="CircleDot"
            label={"closes #" + issue.number}
            onPress={() => openExternalUrl(issue.url)}
          />
        )),
      ])}
    </>
  );
}
