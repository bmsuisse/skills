import { type PluginHostNavigationActions, openExternalUrl, usePaseo, useRpc, useSettings } from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Text, View } from "react-native";
import { homeUrl } from "../shared/remote";
import { resolveRpc } from "../shared/rpc";
import { adoSettings } from "../shared/settings";
import { startAgentForWorkItem } from "./kickoff";
import { PullRequests } from "./pull-requests";
import { Btn, errorText, fs, Notice, Segmented, type Theme } from "./ui";
import { type StartAgent, WorkItems } from "./work-items";

type Tab = "prs" | "wis";
const TABS = [
  { value: "prs", label: "Pull requests" },
  { value: "wis", label: "Work items" },
] as const;

export function useTarget(rootPath: string) {
  const resolve = useRpc(resolveRpc);
  return useQuery({ queryKey: ["ado", rootPath, "target"], queryFn: () => resolve({ rootPath }), staleTime: 60_000 });
}

export function DevOpsView({
  theme,
  compact,
  rootPath,
  branch,
  navigation,
  openSettings,
}: {
  theme: Theme;
  compact: boolean;
  rootPath: string;
  branch?: string | null;
  navigation?: PluginHostNavigationActions;
  openSettings?: () => void;
}) {
  const [tab, setTab] = useState<Tab>("prs");
  const paseo = usePaseo();
  const settings = useSettings(adoSettings);
  const toast = useToast();
  const target = useTarget(rootPath);

  const startAgent: StartAgent = async (item) => {
    if (settings.status !== "ready") throw new Error("Plugin settings are not loaded yet");
    const { agentId } = await startAgentForWorkItem(paseo, {
      rootPath,
      id: item.id,
      title: item.title,
      url: item.url,
      settings: settings.values,
    });
    toast.show(`Agent started on #${item.id}`, { variant: "success" });
    navigation?.openAgent({ agentId });
  };

  const resolved = target.data?.target;
  const muted = { color: theme.colors.foregroundMuted, fontSize: fs(theme, "sm") };

  return (
    <View style={{ flex: 1, minHeight: 0, backgroundColor: theme.colors.surface0 }}>
      <View
        style={{
          paddingHorizontal: compact ? 12 : 16,
          paddingTop: 10,
          paddingBottom: 6,
          gap: 8,
          borderBottomWidth: 1,
          borderBottomColor: theme.colors.border,
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <Text style={[muted, { flex: 1 }]} numberOfLines={1}>
            {resolved
              ? `${resolved.organization} / ${resolved.project}${resolved.repository ? ` / ${resolved.repository}` : ""}${resolved.source === "settings" ? " (from settings)" : ""}`
              : " "}
          </Text>
          {resolved ? (
            <Btn theme={theme} icon="ExternalLink" compact onPress={() => void openExternalUrl(homeUrl(resolved))} />
          ) : null}
          {openSettings ? <Btn theme={theme} icon="Settings" compact onPress={openSettings} /> : null}
        </View>
        {resolved ? <Segmented theme={theme} options={TABS} value={tab} onChange={setTab} /> : null}
      </View>
      {target.isError ? (
        <Notice theme={theme} tone="danger" text={errorText(target.error)} />
      ) : target.isPending ? (
        <Notice theme={theme} text="Looking up the Azure DevOps project…" />
      ) : !resolved ? (
        <View style={{ padding: 12, gap: 8 }}>
          <Notice theme={theme} text={`This project is not linked to Azure DevOps. ${target.data.reason ?? ""}`} />
          {openSettings ? (
            <View style={{ flexDirection: "row", paddingHorizontal: 12 }}>
              <Btn theme={theme} icon="Settings" label="Link a DevOps project" tone="accent" onPress={openSettings} />
            </View>
          ) : null}
        </View>
      ) : tab === "prs" ? (
        <PullRequests theme={theme} compact={compact} rootPath={rootPath} branch={branch} />
      ) : (
        <WorkItems theme={theme} compact={compact} rootPath={rootPath} startAgent={startAgent} />
      )}
    </View>
  );
}
