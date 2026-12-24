import type { PluginPaseoApi } from "@getpaseo/plugin/client";
import { renderPrompt, workItemBranch } from "../shared/remote";

export interface KickoffSettings {
  agentProfileId: string;
  agentWorktree: boolean;
  promptTemplate: string;
}

export const WORK_ITEM_METADATA_KEY = "azure-devops.workItem";

/**
 * Creates a workspace (a fresh worktree on `wi/<id>-<slug>` by default) and starts an agent from the
 * configured profile with the prompt `do <work item link>`.
 */
export async function startAgentForWorkItem(
  paseo: PluginPaseoApi,
  input: { rootPath: string; id: number; title: string; url: string; settings: KickoffSettings },
): Promise<{ agentId: string; workspaceId: string }> {
  const { config } = await paseo.config.get();
  const profiles = config.agentProfiles ?? [];
  // No profile on the host: Claude with its default model and mode
  const profile = profiles.find((p) => p.id === input.settings.agentProfileId) ?? profiles[0] ?? { provider: "claude" };

  let model = profile.model;
  if (!model) {
    const { models, error } = await paseo.providers.listModels(profile.provider, { cwd: input.rootPath });
    const selectable = (models ?? []).filter((m) => m.isSelectable !== false && !m.legacy);
    model = (selectable.find((m) => m.isDefault) ?? selectable[0])?.id;
    if (!model) throw new Error(`No model for provider ${profile.provider}${error ? `: ${error}` : ""}`);
  }

  const title = `#${input.id} ${input.title}`.slice(0, 120);
  const workspace = await paseo.workspaces.create({
    title,
    metadata: { [WORK_ITEM_METADATA_KEY]: input.id },
    source: input.settings.agentWorktree
      ? { kind: "worktree", cwd: input.rootPath, action: "branch-off", branchName: workItemBranch(input.id, input.title) }
      : { kind: "directory", path: input.rootPath },
  });
  const agent = await workspace.agents.create({
    title,
    config: {
      provider: `${profile.provider}/${model}`,
      modeId: profile.modeId,
      thinkingOptionId: profile.thinkingOptionId,
      options: profile.options as Record<string, never> | undefined,
      systemPrompt: profile.systemPrompt,
    },
    prompt: renderPrompt(input.settings.promptTemplate, { url: input.url, id: input.id, title: input.title }),
  });
  return { agentId: agent.id, workspaceId: workspace.id };
}
